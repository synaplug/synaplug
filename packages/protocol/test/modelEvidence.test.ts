import { describe, expect, it } from 'vitest';
import {
  chatResultSchema,
  chatWithEffortParamsSchema,
  chatWithEffortResultSchema,
  effortLevelsOf,
  entryWithinEvidence,
  evidenceLimit,
  evidenceSupport,
  evidenceWithFindings,
  modelEntrySchema,
  modelEvidenceSchema,
  type EvidenceFeature,
  type ModelEntry,
  type ModelEvidence,
} from '../src/index.js';

/** Effort levels (proposal 0001) and model evidence (proposal 0002), protocol 1.2. */

const FEATURES = [
  'vision',
  'tools',
  'forcedToolChoice',
  'reasoning',
  'reasoningEffort',
  'temperature',
  'promptCache',
  'streaming',
] as const satisfies readonly EvidenceFeature[];

const ENTRY: ModelEntry = {
  id: 'm',
  displayName: 'M',
  origin: 'declared',
  capabilities: {
    contextWindow: 200_000,
    maxOutput: 8_000,
    vision: true,
    tools: 'yes',
    forcedToolChoice: 'unknown',
    reasoning: true,
    promptCache: true,
    streaming: true,
  },
};

/** One feature, as each layer gives it; `undefined`: the member is missing. */
const layers = (feature: EvidenceFeature, native?: boolean, adapter?: boolean): ModelEvidence => ({
  native: native === undefined ? {} : { [feature]: { value: native, source: 'declared' } },
  adapter: adapter === undefined ? {} : { [feature]: adapter },
});

describe('effort identifiers and levels', () => {
  const params = (reasoningEffort: unknown) => ({
    connectionId: 'c',
    model: 'm',
    request: { systemPrompt: '', messages: [], stream: true, reasoningEffort },
  });

  it.each(['low', 'High', 'x-high_2', '0', 'a'.repeat(48)])('accepts %s', (level) => {
    expect(chatWithEffortParamsSchema.parse(params(level)).request.reasoningEffort).toBe(level);
    expect(modelEntrySchema.safeParse({ ...ENTRY, reasoningEffortLevels: [level] }).success).toBe(
      true,
    );
  });

  it.each([undefined, null, '', ' high', 'very high', '-high', 'é', 'a'.repeat(49), 3])(
    'refuses %s',
    (level) => {
      expect(chatWithEffortParamsSchema.safeParse(params(level)).success).toBe(false);
      expect(modelEntrySchema.safeParse({ ...ENTRY, reasoningEffortLevels: [level] }).success).toBe(
        false,
      );
    },
  );

  it('the result reports the level the provider applied, or nothing', () => {
    const answer = { content: [{ type: 'text', text: 'ok' }] };
    for (const result of [answer, { ...answer, reportedReasoningEffort: 'High' }])
      expect(chatWithEffortResultSchema.parse(result)).toEqual(result);
    for (const reportedReasoningEffort of ['', 'very high', null, 3])
      expect(
        chatWithEffortResultSchema.safeParse({ ...answer, reportedReasoningEffort }).success,
      ).toBe(false);
    // ai.chat is unchanged: it drops the member.
    expect(chatResultSchema.parse({ ...answer, reportedReasoningEffort: 'high' })).toEqual(answer);
  });

  it('a list holds at most 32 distinct levels and may be empty', () => {
    const accepts = (reasoningEffortLevels: string[]) =>
      modelEntrySchema.safeParse({ ...ENTRY, reasoningEffortLevels }).success;
    const many = (count: number) => Array.from({ length: count }, (_, i) => `l${i}`);
    expect(accepts([])).toBe(true);
    expect(accepts(['high', 'High'])).toBe(true);
    expect(accepts(many(32))).toBe(true);
    expect(accepts(many(33))).toBe(false);
    expect(accepts(['max', 'max'])).toBe(false);
  });

  it('a refusal of either layer wins over the list, an unknown does not', () => {
    const levels = (evidence?: ModelEvidence) =>
      effortLevelsOf({ ...ENTRY, reasoningEffortLevels: ['max'], evidence });
    expect(effortLevelsOf(ENTRY)).toEqual([]);
    expect(levels()).toEqual(['max']);
    for (const [native, adapter] of [
      [undefined, undefined],
      [true, undefined],
      [undefined, true],
      [true, true],
    ])
      expect(levels(layers('reasoningEffort', native, adapter))).toEqual(['max']);
    for (const [native, adapter] of [
      [false, undefined],
      [undefined, false],
      [false, true],
      [true, false],
    ])
      expect(levels(layers('reasoningEffort', native, adapter))).toEqual([]);
  });
});

describe('modelEvidenceSchema', () => {
  it('keeps absent and empty evidence distinct', () => {
    expect(modelEntrySchema.parse(ENTRY)).not.toHaveProperty('evidence');
    const evidence = { native: {}, adapter: {} };
    expect(modelEntrySchema.parse({ ...ENTRY, evidence }).evidence).toEqual(evidence);
  });

  it.each([
    ['null', null],
    ['no adapter', { native: {} }],
    ['no native', { adapter: {} }],
    ['a fact without an origin', { native: { vision: { value: true } }, adapter: {} }],
    ['an estimate', { native: { vision: { value: true, source: 'default' } }, adapter: {} }],
    ['a limit of zero', { native: {}, adapter: { maxOutput: 0 } }],
    ['a limit that is not whole', { native: {}, adapter: { maxOutput: 1.5 } }],
    ['a limit above 2^53 - 1', { native: {}, adapter: { contextWindow: 2 ** 53 } }],
    ['unknown written as text', { native: {}, adapter: { tools: 'unknown' } }],
  ])('refuses %s', (_name, evidence) => {
    expect(modelEvidenceSchema.safeParse(evidence).success).toBe(false);
    expect(modelEntrySchema.safeParse({ ...ENTRY, evidence }).success).toBe(false);
  });

  it('drops a member of a later version', () => {
    const vision = { value: true, source: 'declared' };
    expect(
      modelEvidenceSchema.parse({
        native: { vision: { ...vision, observedAt: 1 }, audio: vision },
        adapter: { audio: true },
      }),
    ).toEqual({ native: { vision }, adapter: {} });
  });
});

describe('reading the evidence', () => {
  it.each([
    // model, adapter, result
    [true, true, 'yes'],
    [true, false, 'no'],
    [true, undefined, 'unknown'],
    [false, true, 'no'],
    [false, false, 'no'],
    [false, undefined, 'no'],
    [undefined, true, 'unknown'],
    [undefined, false, 'no'],
    [undefined, undefined, 'unknown'],
  ] as const)('model %s, adapter %s: %s', (native, adapter, result) => {
    for (const feature of FEATURES) {
      const evidence = layers(feature, native, adapter);
      expect(evidenceSupport(evidence, feature), feature).toBe(result);
      for (const other of FEATURES.filter((f) => f !== feature))
        expect(evidenceSupport(evidence, other), other).toBe('unknown');
    }
  });

  it('a finding of the host replaces the model layer, never a refusal of the adapter', () => {
    for (const native of [undefined, true, false])
      for (const adapter of [undefined, true, false]) {
        const evidence = layers('tools', native, adapter);
        const before = structuredClone(evidence);
        const read = (tools: 'yes' | 'no' | 'unknown') =>
          evidenceSupport(evidenceWithFindings(evidence, { tools }, 'detected'), 'tools');
        expect(read('yes')).toBe(adapter === false ? 'no' : 'yes');
        expect(read('no')).toBe('no');
        expect(read('unknown')).toBe(evidenceSupport(evidence, 'tools'));
        expect(evidence).toEqual(before);
      }
    expect(evidenceWithFindings({ native: {}, adapter: {} }, { tools: 'no' }, 'manual')).toEqual({
      native: { tools: { value: false, source: 'manual' } },
      adapter: {},
    });
  });

  it.each(['contextWindow', 'maxOutput'] as const)(
    '%s: the ceiling is the smallest known value, never a fact about the model',
    (limit) => {
      const read = (native?: number, adapter?: number) =>
        evidenceLimit(
          {
            native: native === undefined ? {} : { [limit]: { value: native, source: 'declared' } },
            adapter: adapter === undefined ? {} : { [limit]: adapter },
          },
          limit,
        );
      expect(read()).toEqual({});
      expect(read(200, 50)).toEqual({ model: 200, ceiling: 50 });
      expect(read(50, 200)).toEqual({ model: 50, ceiling: 50 });
      expect(read(200)).toEqual({ model: 200, ceiling: 200 });
      expect(read(undefined, 50)).toEqual({ ceiling: 50 });
    },
  );
});

describe('entryWithinEvidence', () => {
  it('denies in the 1.1 capabilities what either layer denies', () => {
    for (const evidence of [
      (feature: EvidenceFeature) => layers(feature, false),
      (feature: EvidenceFeature) => layers(feature, true, false),
    ]) {
      const read = (feature: EvidenceFeature) =>
        entryWithinEvidence({ ...ENTRY, evidence: evidence(feature) }).capabilities;
      for (const feature of ['vision', 'reasoning', 'promptCache', 'streaming'] as const)
        expect(read(feature)).toEqual({ ...ENTRY.capabilities, [feature]: false });
      for (const feature of ['tools', 'forcedToolChoice'] as const)
        expect(read(feature)).toEqual({ ...ENTRY.capabilities, [feature]: 'no' });
      // Absent, it would mean yes for a model that reasons.
      expect(read('reasoningEffort')).toEqual({ ...ENTRY.capabilities, reasoningEffort: false });
      // It has no 1.1 field.
      expect(read('temperature')).toEqual(ENTRY.capabilities);
    }
  });

  it('lowers a limit to the ceiling and never raises one', () => {
    const read = (contextWindow: number, maxOutput: number) => {
      const evidence: ModelEvidence = {
        native: { contextWindow: { value: contextWindow, source: 'declared' } },
        adapter: { maxOutput },
      };
      return entryWithinEvidence({ ...ENTRY, evidence }).capabilities;
    };
    expect(read(32_000, 1_000)).toEqual({
      ...ENTRY.capabilities,
      contextWindow: 32_000,
      maxOutput: 1_000,
    });
    expect(read(1_000_000, 64_000)).toEqual(ENTRY.capabilities);
  });

  it('gives a lowered value the origin of the fact behind it, never the one of the provider', () => {
    const stated: ModelEntry = {
      ...ENTRY,
      sources: {
        contextWindow: 'declared',
        maxOutput: 'declared',
        vision: 'declared',
        tools: 'declared',
        reasoning: 'declared',
      },
    };
    const read = (evidence: ModelEvidence) => entryWithinEvidence({ ...stated, evidence }).sources;
    // The model has the feature, the connector cannot carry it: not a statement of the provider.
    for (const feature of ['vision', 'tools', 'forcedToolChoice', 'reasoning'] as const)
      expect(read(layers(feature, true, false))).toEqual({
        ...stated.sources,
        [feature]: 'default',
      });
    expect(read({ native: { tools: { value: false, source: 'detected' } }, adapter: {} })).toEqual({
      ...stated.sources,
      tools: 'detected',
    });
    expect(
      read({
        native: { contextWindow: { value: 32_000, source: 'manual' } },
        adapter: { contextWindow: 64_000, maxOutput: 1_000 },
      }),
    ).toEqual({ ...stated.sources, contextWindow: 'manual', maxOutput: 'default' });
    // A value that is not lowered keeps its origin.
    expect(read({ native: {}, adapter: { maxOutput: 64_000, vision: true } })).toEqual(
      stated.sources,
    );
  });

  it('never allows anything and leaves the rest of the entry alone', () => {
    const closed: ModelEntry = {
      ...ENTRY,
      capabilities: { ...ENTRY.capabilities, vision: false, tools: 'unknown' },
      sources: { vision: 'default' },
      reasoningEffortLevels: ['max'],
      evidence: {
        native: {
          vision: { value: true, source: 'declared' },
          tools: { value: true, source: 'declared' },
        },
        adapter: { vision: true, tools: true },
      },
    };
    const before = structuredClone(closed);
    expect(entryWithinEvidence(closed)).toEqual(before);
    entryWithinEvidence({ ...closed, evidence: layers('vision', false) });
    expect(closed).toEqual(before);
    expect(entryWithinEvidence(ENTRY)).toBe(ENTRY);
  });
});
