/** The proposed schemas differ from the published ones by exactly what the two proposals say. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { expect, test } from 'vitest';
import { z } from 'zod';
import * as published from '@synaplug/protocol';
import * as proposed from '../dist/next/packages/protocol/dist/index.js';
import { models } from '../peers/models.js';

type Json = { properties: Record<string, Json>; items: Json; required?: string[] };
const shape = (schema: z.ZodType) =>
  JSON.parse(
    JSON.stringify(z.toJSONSchema(schema, { unrepresentable: 'any', io: 'input' })),
  ) as Json;

test('adds one optional member to a model entry, and changes nothing else', () => {
  // The additions of proposal 0001: its own prototype checks them.
  const requests = Object.entries(proposed.REQUEST_SCHEMAS).filter(
    ([method]) => method !== 'ai.chatWithEffort',
  );
  expect(requests.map(([method]) => method)).toEqual(Object.keys(published.REQUEST_SCHEMAS));
  for (const [method, { params, result }] of requests) {
    const before = published.REQUEST_SCHEMAS[method as published.RequestMethod];
    const after = shape(result);
    if (method === 'initialize') delete after.properties.extendedReasoningEffort;
    if (method === 'ai.listModels') {
      const model = after.properties.models!.items;
      delete model.properties.reasoningEffortLevels;

      const evidence = model.properties.evidence!;
      expect(evidence.required).toEqual(['native', 'adapter']);
      const { native, adapter } = evidence.properties;
      const members = Object.keys(proposed.modelEvidenceSchema.shape.native.shape);
      expect(members).toHaveLength(10);
      expect(Object.keys(native!.properties)).toEqual(members);
      expect(Object.keys(adapter!.properties)).toEqual(members);
      expect([native!.required, adapter!.required]).toEqual([undefined, undefined]);
      for (const member of members) {
        const value = member.match(/contextWindow|maxOutput/)
          ? { type: 'integer', exclusiveMinimum: 0, maximum: Number.MAX_SAFE_INTEGER }
          : { type: 'boolean' };
        expect(adapter!.properties[member]).toEqual(value);
        expect(native!.properties[member]).toEqual({
          type: 'object',
          properties: {
            value,
            source: { type: 'string', enum: ['declared', 'detected', 'manual'] },
          },
          required: ['value', 'source'],
        });
      }
      expect(model.required).not.toContain('evidence');
      delete model.properties.evidence;
    }
    expect(after, `${method} result`).toEqual(shape(before.result));
    expect(shape(params), `${method} params`).toEqual(shape(before.params));
  }
  for (const [method, schema] of Object.entries(proposed.NOTIFICATION_SCHEMAS))
    expect(shape(schema), method).toEqual(
      shape(published.NOTIFICATION_SCHEMAS[method as published.NotificationMethod]),
    );
  expect(shape(proposed.manifestSchema)).toEqual(shape(published.manifestSchema));
});

test.each(['protocol-v1.0.frozen.json', 'protocol-v1.frozen.json'])(
  'the models with evidence pass the frozen schema of %s',
  (name) => {
    const frozen = JSON.parse(
      readFileSync(
        join(import.meta.dirname, '..', '..', '..', 'packages', 'protocol', 'test', 'frozen', name),
        'utf8',
      ),
    ) as { requests: Record<string, { result: object }> };
    const validate = new Ajv2020({ strict: false, validateFormats: false }).compile(
      frozen.requests['ai.listModels']!.result,
    );
    expect(proposed.listModelsResultSchema.parse({ models })).toEqual({ models });
    expect(validate({ models }), JSON.stringify(validate.errors)).toBe(true);
  },
);
