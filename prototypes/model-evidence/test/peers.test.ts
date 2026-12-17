/**
 * The published peers (npm: protocol 1.1.0, sdk 0.3.0, host 0.1.0) against the proposed ones, over
 * the real process channel.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { RPC_ERRORS } from '@synaplug/protocol';
import { connectionId, openRaw, openSession, startProvider } from '../peers/harness.js';
import { entry, legacy, models } from '../peers/models.js';
import { evidenceLimit, evidenceSupport } from '../dist/next/packages/protocol/dist/index.js';
import type { Session } from '../dist/next/packages/host/dist/index.js';

let provider: Awaited<ReturnType<typeof startProvider>>;
const cleanup: Array<() => Promise<void>> = [];
beforeAll(async () => {
  provider = await startProvider();
});
beforeEach(() => void provider.inferences.splice(0));
afterEach(async () => {
  // Emptied first: one peer that does not stop must not fail the tests that follow.
  await Promise.all(cleanup.splice(0).map((stop) => stop()));
});
afterAll(() => provider.stop());

const settings = (list: unknown = models) => ({ provider: provider.url, models: list });
async function open(...args: Parameters<typeof openSession>): Promise<Session> {
  const session = await openSession(...args);
  cleanup.push(session.stop);
  return session;
}
const list = async (session: Session) =>
  (await session.call('ai.listModels', { connectionId })).models;
const chat = (model: string, reasoningEffort?: string, capabilities?: unknown) =>
  ({
    connectionId,
    model,
    request: {
      systemPrompt: '',
      messages: [],
      stream: true,
      ...(reasoningEffort !== undefined && { reasoningEffort }),
    },
    ...(capabilities !== undefined && { capabilities }),
  }) as never;

describe('old and new peers', () => {
  test('published host, proposed connector: the evidence is dropped, the rest is unchanged', async () => {
    const diagnostic = vi.fn();
    const session = await open('published', 'proposed', settings(), diagnostic);
    expect(await list(session)).toEqual(models.map(legacy));
    for (const { id } of models) await session.call('ai.chat', chat(id));
    expect(provider.inferences.map((c) => c.model)).toEqual(models.map((m) => m.id));
    expect(diagnostic.mock.calls).toEqual([['started']]);
  });

  test('proposed host, published connector: no evidence, so the 1.1 reading applies', async () => {
    const diagnostic = vi.fn();
    const session = await open('proposed', 'published', settings(), diagnostic);
    expect(await list(session)).toEqual(models.map(legacy));
    for (const { id } of models) await session.call('ai.chat', chat(id));
    expect(provider.inferences).toHaveLength(models.length);
    expect(diagnostic.mock.calls).toEqual([['started']]);
  });

  test('proposed host, proposed connector: every fact arrives as it was sent', async () => {
    const session = await open('proposed', 'proposed', settings());
    const received = await list(session);
    expect(received).toEqual(models);
    // Absent evidence and empty evidence stay distinct.
    expect(received.find((m) => m.id === 'plain')).not.toHaveProperty('evidence');
    expect(received.find((m) => m.id === 'unknown')?.evidence).toEqual({ native: {}, adapter: {} });
  });

  test('lists 2,000 models with complete evidence', async () => {
    const { evidence } = models.find((m) => m.id === 'complete')!;
    const many = Array.from({ length: 2000 }, (_, i) => entry(`model-${i}`, evidence));
    const session = await open('proposed', 'proposed', settings(many));
    expect(await list(session)).toEqual(many);
  });
});

describe('the rejected designs', () => {
  test.each([
    ['a limit set to null', { capabilities: { ...models[0]!.capabilities, contextWindow: null } }],
    ['a new key in sources', { sources: { streaming: 'default' } }],
  ])('%s: a published host ends the session', async (_name, change) => {
    const diagnostic = vi.fn();
    const bad = { provider: provider.url, list: { models: [{ ...models[0], ...change }] } };
    const session = await open('published', 'faulty', bad, diagnostic);
    await expect(list(session)).rejects.toThrow();
    await session.closed;
    expect(diagnostic).toHaveBeenCalledWith('protocol_error');
  });
});

describe('malformed evidence', () => {
  const declared = { value: true, source: 'declared' };
  const faulty = (evidence: unknown) => ({
    provider: provider.url,
    list: { models: [{ ...models[0], evidence }, models[0]] },
  });

  test.each([
    ['null', null],
    ['no adapter', { native: {} }],
    ['no native', { adapter: {} }],
    ['a fact without an origin', { native: { vision: { value: true } }, adapter: {} }],
    ['an estimate', { native: { vision: { value: true, source: 'default' } }, adapter: {} }],
    ['an unknown origin', { native: { vision: { value: true, source: 'guess' } }, adapter: {} }],
    ['a limit of zero', { native: {}, adapter: { maxOutput: 0 } }],
    ['a limit that is not whole', { native: {}, adapter: { maxOutput: 1.5 } }],
    ['a limit above 2^53 - 1', { native: {}, adapter: { maxOutput: 2 ** 53 } }],
    ['a null fact', { native: { vision: null }, adapter: {} }],
    ['unknown written as text', { native: {}, adapter: { tools: 'unknown' } }],
  ])(
    '%s: the proposed host loses the whole list, the published one ignores it',
    async (_name, evidence) => {
      const diagnostic = vi.fn();
      const session = await open('proposed', 'faulty', faulty(evidence), diagnostic);
      await expect(list(session)).rejects.toThrow();
      await session.closed;
      expect(diagnostic).toHaveBeenCalledWith('protocol_error');

      const older = await open('published', 'faulty', faulty(evidence));
      expect(await list(older)).toEqual([models[0], models[0]]);
    },
  );

  test('a member of a later version is dropped and the rest is kept', async () => {
    const later = {
      native: { vision: { ...declared, observedAt: 1 }, audio: declared },
      adapter: { audio: true },
      probe: {},
    };
    const session = await open('proposed', 'faulty', faulty(later));
    expect((await list(session))[0]?.evidence).toEqual({
      native: { vision: declared },
      adapter: {},
    });
  });
});

describe('with the effort levels of proposal 0001', () => {
  const effort = (native?: boolean, adapter?: boolean) =>
    entry(
      `${native}-${adapter}`,
      {
        native:
          native === undefined ? {} : { reasoningEffort: { value: native, source: 'declared' } },
        adapter: adapter === undefined ? {} : { reasoningEffort: adapter },
      },
      { reasoningEffortLevels: ['max'] },
    );
  const allowed = [
    entry('no-evidence', undefined, { reasoningEffortLevels: ['max'] }),
    effort(),
    effort(true),
    effort(undefined, true),
    effort(true, true),
  ];
  const denied = [
    effort(false),
    effort(undefined, false),
    effort(true, false),
    effort(false, true),
  ];

  test('evidence that denies adjustable effort wins over the list, in the host', async () => {
    const session = await open('proposed', 'proposed', settings([...allowed, ...denied]));
    await list(session);
    for (const { id } of denied)
      await expect(session.call('ai.chatWithEffort', chat(id, 'max'))).rejects.toThrow(
        'effort_not_listed',
      );
    expect(provider.inferences).toEqual([]);
    for (const { id } of allowed) await session.call('ai.chatWithEffort', chat(id, 'max'));
    expect(provider.inferences.map((c) => c.model)).toEqual(allowed.map((m) => m.id));
  });

  test('and in the connector, when the host skips its checks', async () => {
    const peer = await openRaw(settings([...allowed, ...denied]));
    cleanup.push(peer.stop);
    const code = async (id: string) =>
      (await peer.call('ai.chatWithEffort', chat(id, 'max'))).error?.code;
    for (const { id } of denied) expect(await code(id)).toBe(RPC_ERRORS.INVALID_PARAMS);
    expect(provider.inferences).toEqual([]);
    for (const { id } of allowed) expect(await code(id)).toBeUndefined();
  });
});

describe('the 1.1 fields next to the evidence', () => {
  test('a connector that follows the proposal never tells an older host more', async () => {
    const older = await list(await open('published', 'proposed', settings()));
    for (const [i, { evidence }] of models.entries()) {
      if (!evidence) continue;
      const { capabilities } = older[i]!;
      for (const flag of ['vision', 'reasoning', 'promptCache', 'streaming'] as const)
        if (evidenceSupport(evidence, flag) === 'no') expect(capabilities[flag]).toBe(false);
      for (const flag of ['tools', 'forcedToolChoice'] as const)
        if (evidenceSupport(evidence, flag) === 'no') expect(capabilities[flag]).toBe('no');
      if (evidenceSupport(evidence, 'reasoningEffort') === 'no')
        expect(capabilities.reasoningEffort ?? capabilities.reasoning).toBe(false);
      for (const limit of ['contextWindow', 'maxOutput'] as const)
        expect(capabilities[limit]).toBeLessThanOrEqual(
          evidenceLimit(evidence, limit).ceiling ?? Infinity,
        );
    }
  });

  test('neither the schema nor the SDK stops a connector that breaks this rule', async () => {
    // The projection says that images work, the evidence says that the adapter cannot carry them.
    const bold = entry(
      'bold',
      { native: { vision: { value: true, source: 'declared' } }, adapter: { vision: false } },
      { capabilities: { ...models[0]!.capabilities, vision: true } },
    );
    const [older] = await list(await open('published', 'proposed', settings([bold])));
    const [newer] = await list(await open('proposed', 'proposed', settings([bold])));
    expect(older?.capabilities.vision).toBe(true);
    expect(evidenceSupport(newer!.evidence!, 'vision')).toBe('no');
  });

  test('a host that does not know a limit sends the 1.1 value as an estimate, or no view', async () => {
    const session = await open('proposed', 'proposed', settings());
    const values = { ...models[0]!.capabilities, contextWindow: undefined };
    await expect(
      session.call('ai.chat', chat('plain', undefined, { values, sources: {} })),
    ).rejects.toMatchObject({ code: RPC_ERRORS.INVALID_PARAMS });
    expect(provider.inferences).toEqual([]);
    const view = { values: models[0]!.capabilities, sources: { contextWindow: 'default' } };
    await session.call('ai.chat', chat('plain', undefined, view));
    await session.call('ai.chat', chat('plain'));
    expect(provider.inferences).toHaveLength(2);
  });
});
