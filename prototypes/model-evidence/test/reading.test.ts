/** The reading rule of the proposal, as a table. The expected values are written by hand. */
import { describe, expect, test } from 'vitest';
import {
  evidenceLimit,
  evidenceSupport,
  evidenceWithFindings,
  modelEvidenceSchema,
} from '../dist/next/packages/protocol/dist/index.js';

const flags = [
  'vision',
  'tools',
  'forcedToolChoice',
  'reasoning',
  'reasoningEffort',
  'temperature',
  'promptCache',
  'streaming',
] as const;
const facts = modelEvidenceSchema.shape.native.shape.vision.unwrap().shape.source.options;

describe.each(flags)('%s', (flag) => {
  const read = (native?: boolean, adapter?: boolean) =>
    evidenceSupport(
      {
        native: native === undefined ? {} : { [flag]: { value: native, source: 'declared' } },
        adapter: adapter === undefined ? {} : { [flag]: adapter },
      },
      flag,
    );

  test.each([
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
    expect(read(native, adapter)).toBe(result);
  });

  test('every origin counts the same', () => {
    expect(facts).toEqual(['declared', 'detected', 'manual']);
    for (const source of facts)
      expect(
        evidenceSupport(
          { native: { [flag]: { value: true, source } }, adapter: { [flag]: true } },
          flag,
        ),
      ).toBe('yes');
  });

  test('another feature says nothing about this one', () => {
    for (const other of flags.filter((f) => f !== flag))
      expect(
        evidenceSupport(
          {
            native: { [other]: { value: false, source: 'declared' } },
            adapter: { [other]: false },
          },
          flag,
        ),
      ).toBe('unknown');
  });
});

test('a finding of the host replaces the model layer, never a refusal of the adapter', () => {
  for (const native of [undefined, true, false])
    for (const adapter of [undefined, true, false]) {
      const evidence = {
        native:
          native === undefined ? {} : { tools: { value: native, source: 'declared' as const } },
        adapter: adapter === undefined ? {} : { tools: adapter },
      };
      const before = structuredClone(evidence);
      const read = (tools: 'yes' | 'no' | 'unknown') =>
        evidenceSupport(evidenceWithFindings(evidence, { tools }, 'manual'), 'tools');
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

test.each(['contextWindow', 'maxOutput'] as const)(
  '%s: the ceiling never becomes a fact',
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
