/** The proposed schemas differ from the published ones by exactly what the proposal says. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { expect, test } from 'vitest';
import { z } from 'zod';
import * as published from '@synaplug/protocol';
import * as proposed from '../dist/next/packages/protocol/dist/index.js';

type Json = { properties: Record<string, Json>; items: Json; required?: string[] };
const shape = (schema: z.ZodType) =>
  JSON.parse(
    JSON.stringify(z.toJSONSchema(schema, { unrepresentable: 'any', io: 'input' })),
  ) as Json;

test('adds one request method and two optional members, and changes nothing else', () => {
  const { 'ai.chatWithEffort': added, ...requests } = proposed.REQUEST_SCHEMAS;
  expect(Object.keys(requests)).toEqual(Object.keys(published.REQUEST_SCHEMAS));
  expect(proposed.CORE_REQUESTS.filter((m) => m !== 'ai.chatWithEffort')).toEqual([
    ...published.CORE_REQUESTS,
  ]);
  expect(proposed.PLUGIN_REQUESTS).toEqual(published.PLUGIN_REQUESTS);
  expect(proposed.CORE_NOTIFICATIONS).toEqual(published.CORE_NOTIFICATIONS);
  expect(proposed.PLUGIN_NOTIFICATIONS).toEqual(published.PLUGIN_NOTIFICATIONS);

  const changed: string[] = [];
  for (const [method, { params, result }] of Object.entries(requests)) {
    const before = published.REQUEST_SCHEMAS[method as published.RequestMethod];
    const after = shape(result);
    if (method === 'initialize') {
      expect(after.properties.extendedReasoningEffort).toEqual({ type: 'boolean' });
      delete after.properties.extendedReasoningEffort;
      changed.push(method);
    }
    if (method === 'ai.listModels') {
      const model = after.properties.models.items;
      expect(model.properties.reasoningEffortLevels).toEqual({
        type: 'array',
        maxItems: 32,
        items: {
          type: 'string',
          minLength: 1,
          maxLength: 48,
          pattern: '^[A-Za-z0-9][A-Za-z0-9_-]*$',
        },
      });
      delete model.properties.reasoningEffortLevels;
      changed.push(method);
    }
    expect(after, `${method} result`).toEqual(shape(before.result));
    expect(shape(params), `${method} params`).toEqual(shape(before.params));
  }
  expect(changed).toEqual(['initialize', 'ai.listModels']);
  for (const [method, schema] of Object.entries(proposed.NOTIFICATION_SCHEMAS))
    expect(shape(schema), method).toEqual(
      shape(published.NOTIFICATION_SCHEMAS[method as published.NotificationMethod]),
    );
  expect(shape(proposed.manifestSchema)).toEqual(shape(published.manifestSchema));

  // The new method is ai.chat with a required, open effort.
  const extended = shape(added.params);
  const legacy = shape(published.chatParamsSchema);
  expect(extended.properties.request.required).toContain('reasoningEffort');
  expect(legacy.properties.request.required).not.toContain('reasoningEffort');
  extended.properties.request.required = legacy.properties.request.required;
  extended.properties.request.properties.reasoningEffort =
    legacy.properties.request.properties.reasoningEffort;
  expect(extended).toEqual(legacy);
  expect(shape(added.result)).toEqual(shape(published.chatResultSchema));
});

test.each(['protocol-v1.0.frozen.json', 'protocol-v1.frozen.json'])(
  'the new members pass the frozen schemas of %s',
  (name) => {
    const frozen = JSON.parse(
      readFileSync(
        join(import.meta.dirname, '..', '..', '..', 'packages', 'protocol', 'test', 'frozen', name),
        'utf8',
      ),
    ) as { requests: Record<string, { result: object }> };
    const ajv = new Ajv2020({ strict: false, validateFormats: false });
    const initialized = {
      families: [{ family: 'ai.chat', version: 1 }],
      sdkVersion: '0.4.0',
      sandbox: { permission: true },
      extendedReasoningEffort: true,
    };
    const models = {
      models: [
        {
          id: 'm',
          displayName: 'M',
          origin: 'declared',
          capabilities: {
            contextWindow: 8000,
            maxOutput: 1000,
            vision: false,
            tools: 'yes',
            forcedToolChoice: 'unknown',
            reasoning: true,
            promptCache: false,
            streaming: true,
          },
          reasoningEffortLevels: ['low', 'xhigh', 'High'],
        },
      ],
    };
    for (const [method, value] of [
      ['initialize', initialized],
      ['ai.listModels', models],
    ] as const) {
      expect(proposed.REQUEST_SCHEMAS[method].result.safeParse(value).success).toBe(true);
      const validate = ajv.compile(frozen.requests[method].result);
      expect(validate(value), JSON.stringify(validate.errors)).toBe(true);
    }
  },
);
