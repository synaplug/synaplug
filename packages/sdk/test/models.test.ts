import { expect, test, vi } from 'vitest';
import {
  definePlugin,
  PLUGIN_NOTIFICATIONS,
  PLUGIN_REQUESTS,
  RpcPeer,
  RPC_ERRORS,
  type AiChatFamily,
  type ModelEntry,
} from '../src/index.js';

/** Model lists, their evidence and the explicit effort levels (protocol 1.2). */

const entry = (id: string, more: Partial<ModelEntry> = {}): ModelEntry => ({
  id,
  displayName: id,
  origin: 'declared',
  capabilities: {
    contextWindow: 8192,
    maxOutput: 1024,
    vision: true,
    tools: 'yes',
    forcedToolChoice: 'unknown',
    reasoning: true,
    promptCache: false,
    streaming: true,
  },
  ...more,
});
const denied = { native: {}, adapter: { reasoningEffort: false } };

const chat = (model: string, reasoningEffort: string, connectionId = 'first') => ({
  connectionId,
  model,
  request: { systemPrompt: '', messages: [], stream: true, reasoningEffort },
});

/** A host in memory. It checks nothing by itself: the checks under test are those of the SDK. */
async function connect(family: Partial<AiChatFamily>, families = ['ai.chat']) {
  let receive!: (input: unknown) => void;
  const host = new RpcPeer({
    send: (message) => queueMicrotask(() => receive(message)),
    accepts: { requests: PLUGIN_REQUESTS, notifications: PLUGIN_NOTIFICATIONS },
    newAbortController: () => new AbortController(),
    onProtocolError: (detail) => {
      throw new Error(detail);
    },
  });
  const { ready } = definePlugin(
    {
      families: {
        'ai.chat': {
          listModels: async () => ({ models: [] }),
          testConnection: async () => ({ state: 'ok' }),
          chat: async () => ({ content: [] }),
          ...family,
        },
      },
    },
    {
      wire: {
        onMessage: (fn) => void (receive = fn),
        send: (message) => queueMicrotask(() => host.receive(message)),
      },
      exit: vi.fn(),
    },
  );
  await ready;
  const initialized = await host.request('initialize', {
    protocol: 1,
    protocolVersion: '1.2.0',
    product: { id: 'test-host', version: '1.0.0', api: '1.0.0' },
    families,
    locale: 'en',
    connections: [],
    settings: {},
  });
  return { host, initialized };
}
const answer = { content: [{ type: 'text' as const, text: 'ok' }] };

test('advertises ai.chatWithEffort only when the connector implements it', async () => {
  const chatWithEffort = vi.fn(async () => answer);
  const { initialized } = await connect({ chatWithEffort });
  expect(initialized.extendedReasoningEffort).toBe(true);
  expect((await connect({ chatWithEffort }, [])).initialized).not.toHaveProperty(
    'extendedReasoningEffort',
  );
  const without = await connect({});
  expect(without.initialized).not.toHaveProperty('extendedReasoningEffort');
  await expect(
    without.host.request('ai.chatWithEffort', chat('deep', 'max')),
  ).rejects.toMatchObject({ code: RPC_ERRORS.METHOD_NOT_FOUND });
});

test('runs exactly the listed levels and refuses the others before the connector', async () => {
  const lists: Record<string, ModelEntry[]> = {
    first: [
      entry('deep', { reasoningEffortLevels: ['low', 'max', 'High'] }),
      entry('other', { reasoningEffortLevels: ['minimal'] }),
      entry('silent'),
      entry('none', { reasoningEffortLevels: [] }),
      entry('fixed', { reasoningEffortLevels: ['max'], evidence: denied }),
    ],
    second: [entry('deep', { reasoningEffortLevels: ['low'] })],
  };
  const listModels = vi.fn<AiChatFamily['listModels']>(async (_, { connectionId }) => ({
    models: lists[connectionId] ?? [],
  }));
  const chatWithEffort = vi.fn<NonNullable<AiChatFamily['chatWithEffort']>>(
    async (_, __, { emitDelta }) => {
      emitDelta('plan', 'thinking');
      emitDelta('ok');
      return answer;
    },
  );
  const { host } = await connect({ listModels, chatWithEffort });
  for (const params of [
    chat('deep', 'medium'),
    chat('deep', 'high'),
    chat('deep', 'minimal'),
    chat('deep', 'max', 'second'),
    chat('silent', 'high'),
    chat('none', 'high'),
    chat('fixed', 'max'),
    chat('missing', 'max'),
  ])
    await expect(host.request('ai.chatWithEffort', params)).rejects.toMatchObject({
      code: RPC_ERRORS.INVALID_PARAMS,
    });
  expect(chatWithEffort).not.toHaveBeenCalled();

  const deltas: unknown[] = [];
  host.on('ai.delta', ({ id, type, text }) => deltas.push([id, type, text]));
  const ids: unknown[] = [];
  for (const level of ['low', 'max', 'High'])
    expect(
      await host.request('ai.chatWithEffort', chat('deep', level), undefined, (id) => ids.push(id)),
    ).toEqual(answer);
  expect(chatWithEffort.mock.calls.map(([, p]) => p.request.reasoningEffort)).toEqual([
    'low',
    'max',
    'High',
  ]);
  expect(deltas).toEqual(
    ids.flatMap((id) => [
      [id, 'thinking', 'plan'],
      [id, 'delta', 'ok'],
    ]),
  );
  // The connector listed once per connection, by itself.
  expect(listModels.mock.calls.map(([, p]) => p.connectionId)).toEqual(['first', 'second']);
});

test('passes on the level the provider reported, and fails when it differs', async () => {
  let reported: string | undefined;
  const { host } = await connect({
    listModels: async () => ({ models: [entry('deep', { reasoningEffortLevels: ['xhigh'] })] }),
    chatWithEffort: async () => ({
      ...answer,
      ...(reported !== undefined && { reportedReasoningEffort: reported }),
    }),
  });
  const call = () => host.request('ai.chatWithEffort', chat('deep', 'xhigh'));
  expect(await call()).toEqual(answer);
  reported = 'xhigh';
  expect(await call()).toEqual({ ...answer, reportedReasoningEffort: 'xhigh' });
  for (reported of ['high', 'XHIGH'])
    await expect(call()).rejects.toMatchObject({
      code: RPC_ERRORS.PROVIDER_ERROR,
      data: { kind: 'INVALID_REQUEST', providerCode: 'reasoning_effort_mismatch' },
    });
});

test('forgets every list when the connections change, one in progress included', async () => {
  let levels = ['max'];
  let release: (() => void) | undefined;
  const { host } = await connect({
    async listModels() {
      const models = [entry('deep', { reasoningEffortLevels: levels })];
      if (release === undefined) await new Promise<void>((resolve) => (release = resolve));
      return { models };
    },
    chatWithEffort: async () => answer,
  });
  const pending = host.request('ai.listModels', { connectionId: 'first' });
  await vi.waitFor(() => expect(release).toBeDefined());
  levels = ['low'];
  host.notify('connections.changed', { connections: [] });
  await host.request('$/ping', undefined);
  release?.();
  expect((await pending).models[0]?.reasoningEffortLevels).toEqual(['max']);
  await expect(host.request('ai.chatWithEffort', chat('deep', 'max'))).rejects.toMatchObject({
    code: RPC_ERRORS.INVALID_PARAMS,
  });
  expect(await host.request('ai.chatWithEffort', chat('deep', 'low'))).toEqual(answer);

  levels = ['High'];
  host.notify('connections.changed', { connections: [] });
  await expect(host.request('ai.chatWithEffort', chat('deep', 'low'))).rejects.toMatchObject({
    code: RPC_ERRORS.INVALID_PARAMS,
  });
});

test.each([
  ['a limit', entry('bad', { evidence: { native: {}, adapter: { maxOutput: -7 } } })],
  ['a level', entry('bad', { reasoningEffortLevels: ['not a level'] })],
  ['a duplicate', entry('bad', { reasoningEffortLevels: ['max', 'max'] })],
])('%s that is malformed fails the list and the error names the model', async (_name, bad) => {
  const { host } = await connect({ listModels: async () => ({ models: [entry('good'), bad] }) });
  const error = await host
    .request('ai.listModels', { connectionId: 'first' })
    .catch((e: unknown) => e as Error);
  expect(error).toMatchObject({
    code: RPC_ERRORS.INTERNAL_ERROR,
    message: expect.stringMatching(/^invalid model list at models\.1\..+ \(model "bad"\)$/),
  });
  // It gives the place, never the value.
  expect(String(error)).not.toMatch(/-7|not a level/);
  expect(await host.request('$/ping', undefined)).toEqual({ ok: true });
});

test.each([
  [null, 'invalid model list at its root'],
  [{}, 'invalid model list at models'],
  [{ models: [{}] }, 'invalid model list at models.0.id'],
])('a list without a usable model: %j', async (list, message) => {
  const { host } = await connect({ listModels: async () => list as never });
  await expect(host.request('ai.listModels', { connectionId: 'first' })).rejects.toMatchObject({
    code: RPC_ERRORS.INTERNAL_ERROR,
    message,
  });
});

test('lowers the 1.1 capabilities to the evidence, so that an older host is not told more', async () => {
  const evidence = {
    native: { tools: { value: false, source: 'detected' as const } },
    adapter: { vision: false, maxOutput: 512 },
  };
  const models = [entry('plain'), entry('limited', { evidence })];
  const { host } = await connect({ listModels: async () => ({ models }) });
  const { capabilities } = entry('any');
  expect((await host.request('ai.listModels', { connectionId: 'first' })).models).toEqual([
    entry('plain'),
    entry('limited', {
      evidence,
      capabilities: { ...capabilities, vision: false, tools: 'no', maxOutput: 512 },
      sources: { vision: 'default', tools: 'detected', maxOutput: 'default' },
    }),
  ]);
});
