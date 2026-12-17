import { crc32 } from 'node:zlib';
import { test, expect, beforeAll, vi } from 'vitest';
import { generateKeyPairSync, sign } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import { build } from 'vite';
import { pack } from '@synaplug/sdk/pack';
import { RPC_ERRORS, type ModelEntry } from '@synaplug/protocol';
import { openConnector, inspectPackage, type HostOptions } from '../src/index.js';

const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const product = { id: 'test-host', api: '1.0.0', families: { 'ai.chat': 1 } };
const connectionId = 'local';
const request = { messages: [], systemPrompt: '', stream: true };
const params = (model: string) => ({ model, connectionId, request });
const policy: HostOptions = {
  version: '1.0.0',
  product,
  keys: new Map([['test', { publisher: 'acme', publicKey }]]),
  connections: [{ id: connectionId, name: 'Local', settings: {}, secretsSet: ['token'] }],
  approve: () => true,
};
const manifest = {
  format: 'synaplug/1',
  id: 'acme.echo',
  version: '1.0.0',
  publisher: { id: 'acme', name: 'Acme' },
  name: { en: 'Echo' },
  protocol: '^1.1.0',
  entry: { runtime: 'node', main: 'main.mjs' },
  capabilities: [{ family: 'ai.chat', version: 1 }],
  connection: {
    multiple: true,
    fields: [{ type: 'secret', id: 'token', required: false, label: { en: 'Token' } }],
  },
  permissions: { network: [] as string[], oauth: false, storage: false },
};
function signature(bytes: Buffer) {
  return JSON.stringify({
    alg: 'ed25519',
    keyId: 'test',
    sig: sign(null, bytes, privateKey).toString('base64'),
  });
}

let code: Buffer;
let zip: Buffer;
function archive(overrides: Record<string, unknown> = {}, source = code) {
  return pack({
    manifest: { ...manifest, ...overrides },
    files: new Map([['main.mjs', source]]),
    signature,
  }).zip;
}
beforeAll(async () => {
  const outDir = mkdtempSync(join(tmpdir(), 'example-build-'));
  try {
    await build({
      configFile: false,
      logLevel: 'silent',
      build: {
        target: 'node22',
        minify: false,
        outDir,
        emptyOutDir: true,
        lib: {
          entry: fileURLToPath(new URL('./connector.ts', import.meta.url)),
          formats: ['es'],
          fileName: () => 'main.mjs',
        },
        rolldownOptions: { external: /^node:/ },
      },
    });
    code = readFileSync(join(outDir, 'main.mjs'));
    zip = archive();
  } finally {
    rmSync(outDir, { recursive: true, force: true });
  }
}, 20000);

test('carries per-field evidence and a correlated tool reply through both peers', async () => {
  const session = await openConnector(zip, policy);
  try {
    const { models } = await session.call('ai.listModels', { connectionId });
    expect(models[0]).toMatchObject({
      sources: { contextWindow: 'default', maxOutput: 'detected', vision: 'declared' },
      extraSources: { text: 'declared' },
    });
    const query = {
      ...params('lookup'),
      request: {
        ...request,
        tools: [{ name: 'lookup', description: 'Look up a term', inputSchema: { type: 'object' } }],
      },
    };
    const call = await session.call('ai.chat', query);
    expect(call.content).toEqual([
      { type: 'tool_use', id: 'step-1', name: 'lookup', input: { term: 'demo' } },
    ]);
    for (const denied of [true, false]) {
      const result = await session.call('ai.chat', {
        ...query,
        request: {
          ...query.request,
          messages: [
            { role: 'assistant', content: call.content },
            {
              role: 'user',
              content: [
                { type: 'tool_result', tool_use_id: 'step-1', content: 'found', is_error: denied },
              ],
            },
          ],
        },
      });
      expect(result.content).toEqual([{ type: 'text', text: denied ? 'denied' : 'found' }]);
    }
  } finally {
    await session.stop();
  }
});
const capabilities = {
  contextWindow: 8192,
  maxOutput: 1024,
  vision: false,
  tools: 'unknown',
  forcedToolChoice: 'unknown',
  reasoning: true,
  promptCache: false,
  streaming: true,
} as const;
const model = (id: string, more: Partial<ModelEntry> = {}): ModelEntry => ({
  id,
  displayName: id,
  origin: 'declared',
  capabilities,
  ...more,
});
const withEffort = (id: string, reasoningEffort: string) => ({
  ...params(id),
  request: { ...request, reasoningEffort },
});

test('sends only the levels this session listed, exactly, and passes the evidence on', async () => {
  const evidence = {
    native: { reasoningEffort: { value: true, source: 'declared' as const } },
    adapter: {},
  };
  const models = [
    model('deep', { reasoningEffortLevels: ['low', 'max', 'High'], evidence }),
    model('silent'),
    model('fixed', {
      capabilities: { ...capabilities, reasoningEffort: false },
      reasoningEffortLevels: ['max'],
      evidence: { native: {}, adapter: { reasoningEffort: false } },
    }),
    model('slow', { reasoningEffortLevels: ['max'] }),
    model('substituted', { reasoningEffortLevels: ['max'] }),
    model('confirmed', { reasoningEffortLevels: ['max'] }),
  ];
  const options = { ...policy, settings: { models } };
  const session = await openConnector(zip, options);
  try {
    expect(session.initialized.extendedReasoningEffort).toBe(true);
    const call = (id: string, level: string) =>
      session.call('ai.chatWithEffort', withEffort(id, level));
    await expect(call('deep', 'max')).rejects.toThrow('effort_not_listed');
    const list = await session.call('ai.listModels', { connectionId });
    expect(list.models).toEqual(models);
    // What the application does with the result does not widen what the host sends.
    list.models[1]!.reasoningEffortLevels = ['max'];
    for (const [id, level] of [
      ['deep', 'medium'],
      ['deep', 'high'],
      ['silent', 'max'],
      ['fixed', 'max'],
      ['missing', 'max'],
    ] as const)
      await expect(call(id, level)).rejects.toThrow('effort_not_listed');

    for (const level of ['low', 'max', 'High']) {
      const seen: string[] = [];
      const result = await session.call('ai.chatWithEffort', withEffort('deep', level), {
        onDelta: (d) => void seen.push(`${d.type}:${d.text}`),
      });
      expect(result.content).toEqual([{ type: 'text', text: level }]);
      expect(seen).toEqual(['thinking:plan', 'delta:a']);
    }
    expect(await call('confirmed', 'max')).toMatchObject({ reportedReasoningEffort: 'max' });
    expect(await call('deep', 'max')).not.toHaveProperty('reportedReasoningEffort');
    await expect(call('substituted', 'max')).rejects.toMatchObject({
      code: RPC_ERRORS.PROVIDER_ERROR,
      data: { kind: 'INVALID_REQUEST', providerCode: 'reasoning_effort_mismatch' },
    });
    const controller = new AbortController();
    await expect(
      session.call('ai.chatWithEffort', withEffort('slow', 'max'), {
        signal: controller.signal,
        onDelta: (d) => {
          if (d.text === 'a') controller.abort();
        },
      }),
    ).rejects.toMatchObject({ code: RPC_ERRORS.REQUEST_CANCELLED });
    expect(await session.call('ai.testConnection', { connectionId })).toEqual({ state: 'ok' });
  } finally {
    await session.stop();
  }
  // A list of an earlier session does not count.
  const next = await openConnector(zip, options);
  try {
    await expect(next.call('ai.chatWithEffort', withEffort('deep', 'max'))).rejects.toThrow(
      'effort_not_listed',
    );
  } finally {
    await next.stop();
  }
});

test('keeps ai.chat for a connector that does not advertise the method', async () => {
  const models = [model('echo', { reasoningEffortLevels: ['max'] })];
  const session = await openConnector(zip, {
    ...policy,
    settings: { models, withoutEffort: true },
  });
  try {
    expect(session.initialized).not.toHaveProperty('extendedReasoningEffort');
    await session.call('ai.listModels', { connectionId });
    await expect(session.call('ai.chatWithEffort', withEffort('echo', 'max'))).rejects.toThrow(
      'effort_not_supported',
    );
    const legacy = { ...params('echo'), request: { ...request, reasoningEffort: 'high' as const } };
    expect((await session.call('ai.chat', legacy)).content).toEqual([{ type: 'text', text: 'ab' }]);
  } finally {
    await session.stop();
  }
});

/** A connector without the SDK. It answers what it is given and logs the other methods it gets. */
const raw = (initialize: object, list: object, effort?: object) =>
  archive(
    {},
    Buffer.from(`
      const answers = ${JSON.stringify({
        initialize: {
          families: [{ family: 'ai.chat', version: 1 }],
          sdkVersion: 'none',
          sandbox: { permission: true },
          ...initialize,
        },
        'ai.listModels': list,
        ...(effort && { 'ai.chatWithEffort': effort }),
        'ai.testConnection': { state: 'ok' },
        '$/ping': { ok: true },
        shutdown: null,
      })};
      const others = [];
      process.on('message', ({ id, method }) => {
        const body = method in answers
          ? { result: method === 'ai.testConnection' ? { state: 'ok', detail: others.join() } : answers[method] }
          : { error: { code: -32601, message: 'unknown method: ' + method } };
        if (!(method in answers)) others.push(method);
        process.send({ jsonrpc: '2.0', id, ...body });
        if (method === 'shutdown') setTimeout(() => process.exit(0), 20);
      });
      process.once('disconnect', () => process.exit(0));
    `),
  );

test('surfaces a refused method without a second attempt or a fallback', async () => {
  const list = { models: [model('deep', { reasoningEffortLevels: ['max'] })] };
  const session = await openConnector(raw({ extendedReasoningEffort: true }, list), policy);
  try {
    await session.call('ai.listModels', { connectionId });
    await expect(
      session.call('ai.chatWithEffort', withEffort('deep', 'max')),
    ).rejects.toMatchObject({ code: RPC_ERRORS.METHOD_NOT_FOUND });
    const { detail } = await session.call('ai.testConnection', { connectionId });
    expect(detail).toBe('ai.chatWithEffort');
  } finally {
    await session.stop();
  }
});

test('refuses a result that reports another level than the one requested', async () => {
  const list = { models: [model('deep', { reasoningEffortLevels: ['max'] })] };
  const answer = { content: [{ type: 'text', text: 'ok' }], reportedReasoningEffort: 'high' };
  const session = await openConnector(raw({ extendedReasoningEffort: true }, list, answer), policy);
  try {
    await session.call('ai.listModels', { connectionId });
    await expect(session.call('ai.chatWithEffort', withEffort('deep', 'max'))).rejects.toThrow(
      'effort_mismatch',
    );
    expect(await session.call('ai.testConnection', { connectionId })).toMatchObject({
      state: 'ok',
    });
  } finally {
    await session.stop();
  }
});

test('ends the session of a connector that sends malformed evidence', async () => {
  const diagnostic = vi.fn();
  const bad = { ...model('deep'), evidence: { native: {}, adapter: { maxOutput: 0 } } };
  const session = await openConnector(raw({}, { models: [bad] }), { ...policy, diagnostic });
  try {
    await expect(session.call('ai.listModels', { connectionId })).rejects.toThrow();
    await session.closed;
    expect(diagnostic).toHaveBeenCalledWith('protocol_error');
  } finally {
    await session.stop();
  }
});

test('checks signatures, digests and approval before any process starts', async () => {
  const approve = vi.fn(() => false);
  const diagnostic = vi.fn();
  const options = { ...policy, approve, diagnostic };
  const files = new Map([['main.mjs', code]]);
  const unsigned = pack({ manifest, files });
  const bad = pack({ manifest, files, signature: () => signature(Buffer.alloc(0)) });
  await expect(openConnector(unsigned.zip, options)).rejects.toMatchObject({ reason: 'unsigned' });
  await expect(openConnector(bad.zip, options)).rejects.toMatchObject({ reason: 'bad_signature' });
  await expect(openConnector(zip, { ...options, keys: new Map() })).rejects.toMatchObject({
    reason: 'unknown_key',
  });
  await expect(
    openConnector(zip, {
      ...options,
      keys: new Map([
        ['test', { publisher: 'acme', publicKey: generateKeyPairSync('ed25519').publicKey }],
      ]),
    }),
  ).rejects.toMatchObject({ reason: 'bad_signature' });
  const modified = Buffer.from(zip);
  modified[modified.readUInt16LE(26) + 30] ^= 1;
  await expect(openConnector(modified, options)).rejects.toMatchObject({ reason: 'corrupt' });
  expect(approve).not.toHaveBeenCalled();
  await expect(openConnector(zip, options)).rejects.toMatchObject({ reason: 'permission_refused' });
  expect(approve).toHaveBeenCalledWith(
    expect.objectContaining({ keyId: 'test', permissionLevel: 'isolated' }),
  );
  expect(diagnostic).not.toHaveBeenCalled();
});
test('refuses unsupported permissions and incompatible declarations', async () => {
  const approve = vi.fn(() => true);
  for (const extra of [
    { oauth: true },
    { env: ['LANG'] },
    { processes: ['git'] },
    { files: [{ path: '~/example', access: 'read' }] },
  ]) {
    await expect(
      openConnector(archive({ permissions: { ...manifest.permissions, ...extra } }), {
        ...policy,
        approve,
      }),
    ).rejects.toMatchObject({ reason: 'unsupported_permissions' });
  }
  expect(approve).not.toHaveBeenCalled();
  expect(() => inspectPackage(archive({ protocol: '^2.0.0' }), policy)).toThrow(
    'protocol_not_covered',
  );
  expect(() =>
    inspectPackage(zip, { ...policy, product: { ...product, protocol: '2.0.0' } }),
  ).toThrow('unsupported_protocol');
  expect(() => inspectPackage(Buffer.alloc(2), policy)).toThrow('not_a_zip');
  expect(inspectPackage(archive({}, Buffer.alloc(1024 * 1024 + 1)), policy).keyId).toBe('test');
});

test('discovers, enforces connection scope, waits for streamed fragments and preserves usage', async () => {
  const session = await openConnector(zip, {
    ...policy,
    approve: (p) => {
      p.manifest.entry.main = 'changed';
      return true;
    },
  });
  try {
    expect(session.initialized.sandbox.permission).toBe(true);
    expect((await session.call('ai.listModels', { connectionId })).models[0].id).toBe('echo');
    await expect(session.call('ai.listModels', { connectionId: 'foreign' })).rejects.toThrow(
      'unknown_connection',
    );
    await expect(
      session.call('ai.testConnection', {
        connectionId: 'new',
        draft: { name: 'New', settings: {}, secrets: { token: null } },
      }),
    ).resolves.toEqual({ state: 'ok' });
    await expect(
      session.call('ai.testConnection', {
        connectionId: 'new',
        draft: { name: 'New', settings: {}, secrets: { other: null } },
      }),
    ).rejects.toThrow('unknown_secret');
    await expect(session.call('ai.chat', params('missing'))).rejects.toMatchObject({
      code: RPC_ERRORS.PROVIDER_ERROR,
      data: { kind: 'MODEL_NOT_FOUND' },
    });
    const seen: string[] = [];
    const result = await session.call('ai.chat', params('echo'), {
      onDelta: async (d) => {
        await delay(d.text === 'a' ? 40 : 1);
        seen.push(d.text);
      },
    });
    expect(seen).toEqual(['a', 'b']);
    expect(result.usage).toEqual({ inputTokens: 10, outputTokens: 5, priceUsd: 0.012 });
  } finally {
    await session.stop();
  }
  await session.closed;
  await expect(session.call('ai.listModels', { connectionId })).rejects.toThrow('closed');
});
test('restricts secret access to declared fields and assigned connections', async () => {
  const get = vi.fn(async () => null);
  const session = await openConnector(zip, { ...policy, secrets: { get } });
  try {
    for (const model of ['outside', 'other-field', 'write'])
      await expect(session.call('ai.chat', params(model))).rejects.toMatchObject({
        code: RPC_ERRORS.HOST_REFUSED,
      });
    expect(get).not.toHaveBeenCalled();
    await session.call('ai.chat', params('secret'));
    expect(get).toHaveBeenCalledWith('acme.echo', connectionId, 'token');
    get.mockRejectedValueOnce(new Error('private storage detail'));
    await expect(session.call('ai.chat', params('secret'))).rejects.toMatchObject({
      message: 'Secret access refused',
    });
  } finally {
    await session.stop();
  }
});
test('cancels a single request or a slow callback and keeps other calls alive', async () => {
  const session = await openConnector(zip, policy);
  try {
    for (const model of ['slow', 'echo']) {
      const controller = new AbortController();
      const seen: string[] = [];
      await expect(
        session.call('ai.chat', params(model), {
          signal: controller.signal,
          onDelta: async (d) => {
            seen.push(d.text);
            setTimeout(() => controller.abort(), 30);
            await new Promise<void>(() => {});
          },
        }),
      ).rejects.toMatchObject({ code: RPC_ERRORS.REQUEST_CANCELLED });
      expect(seen).toEqual(['a']);
    }
    await expect(
      session.call('ai.chat', params('echo'), {
        onDelta: async () => {
          throw new Error('refusal');
        },
      }),
    ).rejects.toThrow('refusal');
    await expect(
      session.call('ai.chat', params('overflow'), { onDelta: () => new Promise<void>(() => {}) }),
    ).rejects.toThrow('Stream queue full');
    expect(await session.call('ai.testConnection', { connectionId })).toEqual({ state: 'ok' });
  } finally {
    await session.stop();
  }
});
test('stop interrupts queued work and waits for process cleanup', async () => {
  const session = await openConnector(zip, policy);
  const seen: string[] = [];
  const call = session.call('ai.chat', params('echo'), {
    onDelta: async (d) => {
      seen.push(d.text);
      await delay(25);
      await session.stop();
      await new Promise<void>(() => {});
    },
  });
  try {
    await expect(call).rejects.toThrow();
    expect(seen).toEqual(['a']);
  } finally {
    await session.stop();
  }
});
test.each(['blocked', 'exit'])(
  'rejects outstanding calls when the process is %s',
  async (model) => {
    const diagnostic = vi.fn();
    const session = await openConnector(zip, {
      ...policy,
      diagnostic,
      timings: { pingEveryMs: 100, pingTimeoutMs: 200 },
    });
    try {
      await expect(session.call('ai.chat', params(model))).rejects.toThrow();
      await session.closed;
      if (model === 'blocked') expect(diagnostic).toHaveBeenCalledWith('ping_timeout');
    } finally {
      await session.stop();
    }
  },
);
test('terminates a process that never initializes', async () => {
  await expect(
    openConnector(archive({}, Buffer.from('setInterval(()=>{},1000)')), {
      ...policy,
      timings: { initializeTimeoutMs: 200 },
    }),
  ).rejects.toMatchObject({ code: RPC_ERRORS.REQUEST_CANCELLED });
});
test('gives network access only after review and reports effective permissions', async () => {
  let requests = 0;
  const server = createServer((_, res) => {
    requests++;
    res.end('ok');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected TCP');
    const settings = { url: 'http://127.0.0.1:' + address.port };
    if (process.allowedNodeEnvironmentFlags.has('--allow-net')) {
      expect(inspectPackage(zip, policy).network).toBe('denied');
      const denied = await openConnector(zip, { ...policy, settings });
      try {
        await expect(denied.call('ai.chat', params('network'))).rejects.toThrow();
      } finally {
        await denied.stop();
      }
      expect(requests).toBe(0);
    }
    const allowed = archive({ permissions: { ...manifest.permissions, network: ['loopback'] } });
    const session = await openConnector(allowed, {
      ...policy,
      settings,
      approve: (p) =>
        p.network === 'unrestricted' && p.manifest.permissions.network[0] === 'loopback',
    });
    try {
      await session.call('ai.chat', params('network'));
      expect(requests).toBe(1);
    } finally {
      await session.stop();
    }
  } finally {
    server.close();
  }
});
test('binds trusted keys to both publisher and connector prefix before approval', async () => {
  const approve = vi.fn(() => true);
  for (const body of [{ id: 'other.echo' }, { publisher: { id: 'other', name: 'Other' } }]) {
    await expect(openConnector(archive(body), { ...policy, approve })).rejects.toMatchObject({
      reason: 'publisher_mismatch',
    });
  }
  expect(approve).not.toHaveBeenCalled();
});
test('refuses mismatched local ZIP names and covered bytes with an incorrect digest', () => {
  const altered = Buffer.from(zip);
  altered[30] ^= 1;
  expect(() => inspectPackage(altered, policy)).toThrow('corrupt');
  // Change a stored payload and update both CRCs. Only its signed digest can catch the change.
  const large = archive({}, Buffer.alloc(1024 * 1024 + 1));
  const centralStart = large.readUInt32LE(large.length - 6);
  let central = centralStart;
  for (let i = 0; i < 2; i++) central += 46 + large.readUInt16LE(central + 28);
  const local = large.readUInt32LE(central + 42);
  const start = local + 30 + large.readUInt16LE(local + 26);
  large[start] ^= 1;
  const crc = crc32(large.subarray(start, centralStart));
  large.writeUInt32LE(crc, central + 16);
  large.writeUInt32LE(crc, local + 14);
  expect(() => inspectPackage(large, policy)).toThrow('file_mismatch');
});
test('rejects duplicate identifiers and misplaced secret fields before launch', async () => {
  const [conn] = policy.connections;
  await expect(openConnector(zip, { ...policy, connections: [conn, conn] })).rejects.toThrow(
    'duplicate_connection',
  );
  await expect(
    openConnector(zip, { ...policy, connections: [{ ...conn, settings: { token: 'example' } }] }),
  ).rejects.toThrow('secret_in_settings');
});
test('limits buffered text, refuses other methods and isolates diagnostic failures', async () => {
  const session = await openConnector(zip, {
    ...policy,
    diagnostic: async () => {
      throw new Error('test observer');
    },
  });
  try {
    // @ts-expect-error The same restriction applies to JavaScript callers.
    await expect(session.call('ai.editImage', { connectionId })).rejects.toThrow(
      'unsupported_method',
    );
    await expect(
      session.call('ai.chat', params('large'), { onDelta: () => new Promise<void>(() => {}) }),
    ).rejects.toThrow('Stream queue full');
    expect(await session.call('ai.testConnection', { connectionId })).toEqual({ state: 'ok' });
  } finally {
    await session.stop();
  }
});
