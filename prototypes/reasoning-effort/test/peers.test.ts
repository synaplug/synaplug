/**
 * The published peers (npm: protocol 1.1.0, sdk 0.3.0, host 0.1.0) against the proposed ones, over
 * the real process channel. "No inference" means that the fake provider received no request.
 */
import { setTimeout as delay } from 'node:timers/promises';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { RPC_ERRORS } from '@synaplug/protocol';
import { chat, openRaw, openSession, startProvider } from '../peers/harness.js';
import type { Session } from '../dist/next/packages/host/dist/index.js';

const levels = {
  first: {
    deep: ['low', 'high', 'xhigh', 'max'],
    other: ['minimal'],
    silent: null,
    none: [],
    slow: ['max'],
    refused: ['max'],
    flood: ['max'],
    cased: ['High', 'high'],
    substituted: ['low', 'max'],
    unreported: ['max'],
  },
  second: { deep: ['low'] },
};
const answer = {
  content: [{ type: 'text', text: 'ab' }],
  finishReason: 'stop',
  usage: { inputTokens: 10, outputTokens: 5, reasoningTokens: 3 },
};

let provider: Awaited<ReturnType<typeof startProvider>>;
let settings: { provider: string; levels: typeof levels };
const cleanup: Array<() => Promise<void>> = [];
beforeAll(async () => {
  provider = await startProvider();
  settings = { provider: provider.url, levels };
});
beforeEach(() => provider.reset());
afterEach(async () => {
  // Emptied first: one peer that does not stop must not fail the tests that follow.
  await Promise.all(cleanup.splice(0).map((stop) => stop()));
});
afterAll(() => provider.stop());

async function open(...args: Parameters<typeof openSession>): Promise<Session> {
  const session = await openSession(...args);
  cleanup.push(session.stop);
  return session;
}
async function raw(...args: Parameters<typeof openRaw>) {
  const peer = await openRaw(...args);
  cleanup.push(peer.stop);
  return peer;
}
const list = (session: Session, connectionId = 'first') =>
  session.call('ai.listModels', { connectionId });

describe('published host, proposed connector', () => {
  test('keeps working as before and never learns about the new fields', async () => {
    const diagnostic = vi.fn();
    const session = await open('published', 'proposed', settings, { diagnostic });
    expect(session.initialized).not.toHaveProperty('extendedReasoningEffort');
    const { models } = await list(session);
    expect(models.map((m) => m.id)).toEqual(Object.keys(levels.first));
    for (const model of models) expect(model).not.toHaveProperty('reasoningEffortLevels');

    const deltas: string[] = [];
    for (const effort of [undefined, 'low', 'medium', 'high'])
      expect(
        await session.call('ai.chat', chat('deep', effort) as never, {
          onDelta: (d) => void deltas.push(d.text),
        }),
      ).toEqual(answer);
    expect(provider.inferences.map((c) => [c.method, c.effort])).toEqual([
      ['ai.chat', null],
      ['ai.chat', 'low'],
      ['ai.chat', 'medium'],
      ['ai.chat', 'high'],
    ]);
    expect(deltas).toEqual(Array(4).fill(['plan', 'a', 'b']).flat());
    expect(diagnostic.mock.calls).toEqual([['started']]);
  });

  test('cannot send a new level by either method, and no inference starts', async () => {
    const session = await open('published', 'proposed', settings);
    await list(session);
    await expect(session.call('ai.chatWithEffort', chat('deep', 'xhigh') as never)).rejects.toThrow(
      'unsupported_method',
    );
    await expect(session.call('ai.chat', chat('deep', 'xhigh') as never)).rejects.toMatchObject({
      code: RPC_ERRORS.INVALID_PARAMS,
    });
    expect(provider.inferences).toEqual([]);
  });

  test('refuses before launch a connector that requires protocol 1.2', async () => {
    await expect(
      openSession('published', 'proposed', settings, { protocol: '^1.2.0' }),
    ).rejects.toMatchObject({ reason: 'protocol_not_covered' });
    const session = await open('proposed', 'proposed', settings, { protocol: '^1.2.0' });
    expect(session.initialized.extendedReasoningEffort).toBe(true);
  });
});

describe('proposed host, published connector', () => {
  test('refuses the new method locally and keeps the three levels of ai.chat', async () => {
    const diagnostic = vi.fn();
    const session = await open('proposed', 'published', settings, { diagnostic });
    expect(session.initialized).not.toHaveProperty('extendedReasoningEffort');
    for (const model of (await list(session)).models)
      expect(model).not.toHaveProperty('reasoningEffortLevels');
    for (const effort of ['xhigh', 'high'])
      await expect(
        session.call('ai.chatWithEffort', chat('deep', effort) as never),
      ).rejects.toThrow('effort_not_supported');
    expect(provider.inferences).toEqual([]);

    expect(await session.call('ai.chat', chat('deep') as never)).toEqual(answer);
    expect(await session.call('ai.chat', chat('deep', 'high') as never)).toEqual(answer);
    expect(provider.inferences.map((c) => c.effort)).toEqual([null, 'high']);
    expect(diagnostic.mock.calls).toEqual([['started']]);
  });

  test('a host that sends the method anyway gets METHOD_NOT_FOUND without inference', async () => {
    const peer = await raw('published', settings);
    expect((await peer.call('ai.chatWithEffort', chat('deep', 'xhigh'))).error?.code).toBe(
      RPC_ERRORS.METHOD_NOT_FOUND,
    );
    expect(provider.inferences).toEqual([]);
  });

  test('shows why the two rejected designs are unsafe or breaking', async () => {
    const peer = await raw('published', settings);
    // A fourth value in the closed list of ai.chat: an older connector refuses the message.
    expect((await peer.call('ai.chat', chat('deep', 'xhigh'))).error?.code).toBe(
      RPC_ERRORS.INVALID_PARAMS,
    );
    expect(provider.inferences).toEqual([]);
    // A new optional member of ai.chat: an older connector drops it and runs with its default.
    const params = chat('deep');
    const request = { ...params.request, reasoningEffortLevel: 'xhigh' };
    expect((await peer.call('ai.chat', { ...params, request })).result).toEqual(answer);
    expect(provider.inferences).toEqual([{ method: 'ai.chat', model: 'deep', effort: null }]);
  });
});

describe('proposed host, proposed connector', () => {
  test('forwards every listed level exactly, with fragments and usage', async () => {
    const session = await open('proposed', 'proposed', settings);
    expect(session.initialized.extendedReasoningEffort).toBe(true);
    const { models } = await list(session);
    expect(models.map((m) => m.reasoningEffortLevels)).toEqual(
      Object.values(levels.first).map((l) => l ?? undefined),
    );
    const sent = (['deep', 'cased'] as const).flatMap((model) =>
      levels.first[model].map((effort) => [model, effort]),
    );
    for (const [model, effort] of sent) {
      const deltas: string[] = [];
      expect(
        await session.call('ai.chatWithEffort', chat(model, effort) as never, {
          onDelta: async (d) => {
            await delay(d.text === 'plan' ? 20 : 1);
            deltas.push(`${d.type}:${d.text}`);
          },
        }),
      ).toEqual(answer);
      expect(deltas).toEqual(['thinking:plan', 'delta:a', 'delta:b']);
    }
    await session.call('ai.chat', chat('deep') as never);
    expect(provider.inferences).toEqual([
      ...sent.map(([model, effort]) => ({ method: 'ai.chatWithEffort', model, effort })),
      { method: 'ai.chat', model: 'deep', effort: null },
    ]);
  });

  test.each([
    ['a level the model does not list', 'deep', 'medium', 'first'],
    ['a level of another model', 'other', 'xhigh', 'first'],
    ['a level of the same model on another connection', 'deep', 'xhigh', 'second'],
    ['a model without a list', 'silent', 'high', 'first'],
    ['a model with an empty list', 'none', 'high', 'first'],
    ['an unknown model', 'missing', 'high', 'first'],
    ['another case', 'deep', 'XHIGH', 'first'],
  ])('refuses %s before any inference', async (_name, model, effort, connection) => {
    const session = await open('proposed', 'proposed', settings);
    await list(session, 'first');
    await list(session, 'second');
    await expect(
      session.call('ai.chatWithEffort', chat(model, effort, connection) as never),
    ).rejects.toThrow('effort_not_listed');
    expect(provider.inferences).toEqual([]);
  });

  test('refuses a level until this session has listed the models', async () => {
    // What an earlier session listed does not count.
    await list(await open('proposed', 'proposed', settings));
    const session = await open('proposed', 'proposed', settings);
    const call = () => session.call('ai.chatWithEffort', chat('deep', 'max') as never);
    await expect(call()).rejects.toThrow('effort_not_listed');
    expect(provider.inferences).toEqual([]);
    await list(session);
    expect(await call()).toEqual(answer);
  });

  test('cancels one call, bounds its fragments and keeps the session alive', async () => {
    const session = await open('proposed', 'proposed', settings);
    await list(session);
    const controller = new AbortController();
    const deltas: string[] = [];
    await expect(
      session.call('ai.chatWithEffort', chat('slow', 'max') as never, {
        signal: controller.signal,
        onDelta: (d) => {
          deltas.push(d.text);
          if (d.text === 'a') controller.abort();
        },
      }),
    ).rejects.toMatchObject({ code: RPC_ERRORS.REQUEST_CANCELLED });
    expect(deltas).toEqual(['plan', 'a']);
    await expect(
      session.call('ai.chatWithEffort', chat('flood', 'max') as never, {
        onDelta: () => new Promise<void>(() => {}),
      }),
    ).rejects.toThrow('Stream queue full');
    expect(await session.call('ai.chatWithEffort', chat('deep', 'max') as never)).toEqual(answer);
  });

  test('reports a refusal of the provider without a second attempt', async () => {
    const session = await open('proposed', 'proposed', settings);
    await list(session);
    await expect(
      session.call('ai.chatWithEffort', chat('refused', 'max') as never),
    ).rejects.toMatchObject({
      code: RPC_ERRORS.PROVIDER_ERROR,
      data: { kind: 'INVALID_REQUEST' },
    });
    expect(provider.inferences).toEqual([
      { method: 'ai.chatWithEffort', model: 'refused', effort: 'max' },
    ]);
  });

  test('fails when the provider reports another level, even after fragments', async () => {
    const session = await open('proposed', 'proposed', settings);
    await list(session);
    const deltas: string[] = [];
    await expect(
      session.call('ai.chatWithEffort', chat('substituted', 'max') as never, {
        onDelta: (d) => void deltas.push(d.text),
      }),
    ).rejects.toMatchObject({
      code: RPC_ERRORS.PROVIDER_ERROR,
      data: { kind: 'INVALID_REQUEST', providerCode: 'reasoning_effort_mismatch' },
    });
    expect(deltas).toEqual(['plan', 'a', 'b']);
    expect(provider.inferences).toEqual([
      { method: 'ai.chatWithEffort', model: 'substituted', effort: 'max' },
    ]);
    // The level it applies, a provider that reports none, and the unchanged legacy method.
    for (const [method, model, effort] of [
      ['ai.chatWithEffort', 'substituted', 'low'],
      ['ai.chatWithEffort', 'unreported', 'max'],
      ['ai.chat', 'substituted', 'high'],
    ] as const)
      expect(await session.call(method, chat(model, effort) as never)).toEqual(answer);
  });
});

describe('a peer that breaks the rules', () => {
  const entry = (reasoningEffortLevels?: unknown) => ({
    id: 'deep',
    displayName: 'Deep',
    origin: 'declared',
    capabilities: {
      contextWindow: 1,
      maxOutput: 1,
      vision: false,
      tools: 'no',
      forcedToolChoice: 'no',
      reasoning: true,
      promptCache: false,
      streaming: true,
    },
    ...(reasoningEffortLevels !== undefined && { reasoningEffortLevels }),
  });
  const faulty = (advertised: unknown, listed?: unknown, next = listed) => ({
    provider: provider.url,
    initialize: advertised === undefined ? {} : { extendedReasoningEffort: advertised },
    list: { models: [entry(listed)] },
    nextList: { models: [entry(next)] },
  });

  test.each([undefined, false])(
    'lists levels but advertises %s: the host sends nothing',
    async (advertised) => {
      const session = await open('proposed', 'faulty', faulty(advertised, ['max']));
      await list(session);
      await expect(session.call('ai.chatWithEffort', chat('deep', 'max') as never)).rejects.toThrow(
        'effort_not_supported',
      );
      expect(provider.received).toEqual([]);
    },
  );

  test('advertises a method it does not serve: one attempt, no fallback', async () => {
    const session = await open('proposed', 'faulty', faulty(true, ['max']));
    await list(session);
    await expect(
      session.call('ai.chatWithEffort', chat('deep', 'max') as never),
    ).rejects.toMatchObject({ code: RPC_ERRORS.METHOD_NOT_FOUND });
    await delay(100);
    expect(provider.received).toEqual([
      { method: 'ai.chatWithEffort', model: 'deep', effort: 'max' },
    ]);
  });

  test('changes its list: only the latest one counts', async () => {
    const session = await open('proposed', 'faulty', faulty(true, ['max'], ['low']));
    await list(session);
    await list(session);
    await expect(session.call('ai.chatWithEffort', chat('deep', 'max') as never)).rejects.toThrow(
      'effort_not_listed',
    );
    expect(provider.received).toEqual([]);
  });

  test.each([
    ['an empty identifier', ['']],
    ['an identifier with a space', ['very high']],
    ['an identifier of 49 characters', ['a'.repeat(49)]],
    ['a duplicate', ['max', 'max']],
    ['33 levels', Array.from({ length: 33 }, (_, i) => `l${i}`)],
    ['a value that is not a list', 'max'],
    ['null', null],
  ])(
    'gives %s: the proposed host ends the session, the published one ignores it',
    async (_n, bad) => {
      const diagnostic = vi.fn();
      const session = await open('proposed', 'faulty', faulty(true, bad), { diagnostic });
      await expect(list(session)).rejects.toThrow();
      await session.closed;
      expect(diagnostic).toHaveBeenCalledWith('protocol_error');

      const older = await open('published', 'faulty', faulty(true, bad));
      expect((await list(older)).models).toEqual([entry()]);
    },
  );

  test('a host that skips its checks is refused by the connector before any inference', async () => {
    const peer = await raw('proposed', settings);
    const refused = async (params: unknown) => {
      expect((await peer.call('ai.chatWithEffort', params)).error?.code).toBe(
        RPC_ERRORS.INVALID_PARAMS,
      );
    };
    await refused(chat('deep'));
    for (const effort of ['', 'XHIGH', 'x high', 'a'.repeat(49)])
      await refused(chat('deep', effort));
    await refused(chat('deep', 'medium'));
    await refused(chat('deep', 'xhigh', 'second'));
    await refused(chat('silent', 'high'));
    await refused(chat('none', 'high'));
    expect(provider.inferences).toEqual([]);
    // The connector checks its own current list: the host does not have to ask for it first.
    expect((await peer.call('ai.chatWithEffort', chat('deep', 'xhigh'))).result).toEqual(answer);
  });

  test('a level that a changed connection no longer offers is refused by the connector', async () => {
    const peer = await raw('proposed', settings);
    const call = async (effort: string) =>
      (await peer.call('ai.chatWithEffort', chat('deep', effort))).error?.code;
    expect(await call('xhigh')).toBeUndefined();
    peer.notify('connections.changed', {
      connections: [
        { id: 'first', name: 'first', settings: { levels: '{"deep":["low"]}' }, secretsSet: [] },
      ],
    });
    expect(await call('xhigh')).toBe(RPC_ERRORS.INVALID_PARAMS);
    expect(await call('low')).toBeUndefined();
    expect(provider.inferences.map((c) => c.effort)).toEqual(['xhigh', 'low']);
  });

  test('a list asked for before a change of connections does not count after it', async () => {
    const peer = await raw('proposed', { ...settings, slowList: true });
    peer.notify('connections.changed', {
      connections: [
        { id: 'first', name: 'first', settings: { levels: '{"deep":["max"]}' }, secretsSet: [] },
      ],
    });
    const pending = peer.call('ai.listModels', { connectionId: 'first' });
    peer.notify('connections.changed', {
      connections: [
        { id: 'first', name: 'first', settings: { levels: '{"deep":["low"]}' }, secretsSet: [] },
      ],
    });
    expect(JSON.stringify((await pending).result)).toContain('"reasoningEffortLevels":["max"]');
    expect((await peer.call('ai.chatWithEffort', chat('deep', 'max'))).error?.code).toBe(
      RPC_ERRORS.INVALID_PARAMS,
    );
    expect(provider.inferences).toEqual([]);
  });

  test('a proposed SDK without an implementation neither advertises nor serves the method', async () => {
    const peer = await raw('proposed', { ...settings, withoutEffort: true });
    expect(peer.initialized).not.toHaveProperty('extendedReasoningEffort');
    expect((await peer.call('ai.chatWithEffort', chat('deep', 'xhigh'))).error?.code).toBe(
      RPC_ERRORS.METHOD_NOT_FOUND,
    );
    expect(provider.inferences).toEqual([]);
  });
});
