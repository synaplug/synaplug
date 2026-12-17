import * as fs from 'fs';
import * as path from 'path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  CORE_NOTIFICATIONS,
  CORE_REQUESTS,
  NOTIFICATION_SCHEMAS,
  PLUGIN_NOTIFICATIONS,
  PLUGIN_REQUESTS,
  REQUEST_SCHEMAS,
  manifestSchema,
  readManifest,
  type RequestMethod,
} from '../src/index.js';
import { TEST_HOST } from './support/testHost.js';

/**
 * Protocol 1.2 stays COMPATIBLE with v1.0 and v1.1: an older peer validates
 * every message against its own schemas, and a message outside those schemas is
 * a failure there. The oracles are the frozen copies of v1.0 and v1.1,
 * `protocol-v1.0.frozen.json` and `protocol-v1.1.frozen.json`, NEVER modified:
 * their JSON Schemas (draft 2020-12, generated from the zod schemas of these
 * versions) are run by ajv, as an older peer would run them.
 *
 * - messages from a 1.0 peer pass today's schemas;
 * - 1.1 and 1.2 messages (new fields included) pass the schemas of every earlier
 *   version;
 * - general guard: no closed list (`enum`, `const`) changes, no required
 *   field appears, no method disappears.
 */

interface Frozen {
  methods: Record<string, string[]>;
  requests: Record<string, { params: object; result: object }>;
  notifications: Record<string, object>;
  manifest: object;
}
const frozen = (version: string) =>
  JSON.parse(
    fs.readFileSync(
      path.join(import.meta.dirname, 'frozen', `protocol-v${version}.frozen.json`),
      'utf-8',
    ),
  ) as Frozen;
const BASE = frozen('1.0');
const V1_1 = frozen('1.1');
const EARLIER = [
  ['1.0', BASE],
  ['1.1', V1_1],
] as const;

const ajv = new Ajv2020({ strict: false, allErrors: true, validateFormats: false });
const oldValidators = new Map<object, ReturnType<typeof ajv.compile>>();
function oldAccepts(schema: object, value: unknown): { ok: boolean; errors: unknown } {
  let validate = oldValidators.get(schema);
  if (!validate) {
    validate = ajv.compile(schema);
    oldValidators.set(schema, validate);
  }
  // A `Uint8Array` is opaque to the JSON Schema (`{}`: anything passes), as in the frozen copy.
  const ok = validate(value) as boolean;
  return { ok, errors: validate.errors };
}

const oldParams = (method: string, value: unknown) =>
  oldAccepts(BASE.requests[method].params, value);
const oldResult = (method: string, value: unknown) =>
  oldAccepts(BASE.requests[method].result, value);

const V1_CAPS = {
  contextWindow: 8_000,
  maxOutput: 1_000,
  vision: false,
  tools: 'yes',
  forcedToolChoice: 'unknown',
  reasoning: false,
  promptCache: false,
  streaming: true,
} as const;

const IMAGE_CAPS = {
  sizes: ['1024x1024', 'auto'],
  qualities: ['low', 'high'],
  outputFormats: ['png', 'jpeg'],
  supportsTransparency: true,
  supportsEdit: true,
  supportsMultipleOutputs: true,
  maxImagesPerCall: 4,
  approxLatencySeconds: 20,
  maxReferenceImages: 4,
  priceUsd: [{ size: '1024x1024', quality: 'high', usd: 0.17 }],
};

const CHAT_REQUEST = {
  systemPrompt: 'Test.',
  messages: [{ role: 'user', content: [{ type: 'text', text: 'hello' }] }],
  stream: false,
};

/** Messages a 1.0 peer sends: today's schemas accept them. */
const V1_0_MESSAGES: Array<{ method: RequestMethod; side: 'params' | 'result'; value: unknown }> = [
  {
    method: 'initialize',
    side: 'params',
    value: {
      protocol: 1,
      product: { id: 'test-host', api: '1.0.0', version: '1.4.0' },
      locale: 'en',
      families: ['ai.chat'],
      settings: {},
      connections: [],
    },
  },
  {
    method: 'initialize',
    side: 'result',
    value: {
      families: [{ family: 'ai.chat', version: 1 }],
      sdkVersion: '0.1.0',
      sandbox: { permission: true },
    },
  },
  {
    method: 'ai.listModels',
    side: 'result',
    value: {
      models: [
        {
          id: 'm',
          displayName: 'M',
          capabilities: V1_CAPS,
          origin: 'declared',
          sources: { tools: 'detected', vision: 'default' },
        },
      ],
    },
  },
  {
    method: 'ai.chat',
    side: 'params',
    value: {
      connectionId: 'c',
      model: 'm',
      request: CHAT_REQUEST,
      capabilities: { values: V1_CAPS, sources: { reasoning: 'manual' } },
    },
  },
  {
    method: 'ai.chat',
    side: 'result',
    value: {
      content: [{ type: 'text', text: 'ok' }],
      finishReason: 'stop',
      usage: { inputTokens: 1, outputTokens: 2 },
    },
  },
  { method: 'ai.probeModel', side: 'result', value: { capabilities: V1_CAPS } },
];

/** 1.1 messages: a 1.0 peer must accept them (the new fields are ignored). */
const V1_1_MESSAGES: Array<{ method: string; side: 'params' | 'result'; value: unknown }> = [
  {
    method: 'initialize',
    side: 'params',
    value: {
      protocol: 1,
      protocolVersion: '1.1.0',
      product: { id: 'other-host', api: '3.0.0', version: '1.0.0' },
      locale: 'en',
      families: ['ai.chat'],
      settings: {},
      connections: [],
    },
  },
  {
    method: 'ai.listModels',
    side: 'result',
    value: {
      models: [
        {
          id: 'image-model-1',
          displayName: 'Images',
          capabilities: { ...V1_CAPS, text: false, imageGeneration: IMAGE_CAPS },
          origin: 'declared',
          sources: { tools: 'declared' },
          extraSources: { imageGeneration: 'declared', text: 'manual' },
        },
      ],
    },
  },
  {
    method: 'ai.chat',
    side: 'params',
    value: {
      connectionId: 'c',
      model: 'm',
      request: CHAT_REQUEST,
      capabilities: {
        values: { ...V1_CAPS, text: true, imageGeneration: IMAGE_CAPS },
        sources: {},
        extraSources: { imageGeneration: 'detected' },
      },
    },
  },
  {
    method: 'ai.chat',
    side: 'result',
    value: {
      content: [{ type: 'text', text: 'ok' }],
      usage: { inputTokens: 1, outputTokens: 2, priceUsd: 0.0042 },
    },
  },
  {
    method: 'ai.probeModel',
    side: 'result',
    value: { capabilities: { ...V1_CAPS, imageGeneration: IMAGE_CAPS } },
  },
];

/** 1.2 messages: a 1.0 and a 1.1 peer must accept them (the new fields are ignored). */
const V1_2_MESSAGES: Array<{ method: string; side: 'params' | 'result'; value: unknown }> = [
  {
    method: 'initialize',
    side: 'params',
    value: {
      protocol: 1,
      protocolVersion: '1.2.0',
      product: { id: 'other-host', api: '3.0.0', version: '1.0.0' },
      locale: 'en',
      families: ['ai.chat'],
      settings: {},
      connections: [],
    },
  },
  {
    method: 'initialize',
    side: 'result',
    value: {
      families: [{ family: 'ai.chat', version: 1 }],
      sdkVersion: '0.4.0',
      sandbox: { permission: true },
      extendedReasoningEffort: true,
    },
  },
  {
    method: 'ai.listModels',
    side: 'result',
    value: {
      models: [
        {
          id: 'm',
          displayName: 'M',
          capabilities: { ...V1_CAPS, reasoning: true, reasoningEffort: true },
          origin: 'declared',
          sources: { contextWindow: 'default' },
          reasoningEffortLevels: ['low', 'xhigh', 'High'],
          evidence: {
            native: {
              reasoning: { value: true, source: 'declared' },
              reasoningEffort: { value: true, source: 'detected' },
              maxOutput: { value: 4_096, source: 'manual' },
            },
            adapter: { reasoningEffort: true, contextWindow: 32_000, temperature: false },
          },
        },
      ],
    },
  },
];

/** The paths of a JSON Schema, with what the guard compares at each one. */
function walk(
  node: unknown,
  at: string,
  out: Map<string, { enum?: unknown; const?: unknown; required?: string[] }>,
): void {
  if (Array.isArray(node)) {
    node.forEach((child, index) => walk(child, `${at}[${index}]`, out));
    return;
  }
  if (node === null || typeof node !== 'object') return;
  const record = node as Record<string, unknown>;
  const entry: { enum?: unknown; const?: unknown; required?: string[] } = {};
  if ('enum' in record) entry.enum = record.enum;
  if ('const' in record) entry.const = record.const;
  if (Array.isArray(record.required)) entry.required = record.required as string[];
  if (Object.keys(entry).length > 0) out.set(at, entry);
  for (const [key, child] of Object.entries(record)) walk(child, `${at}/${key}`, out);
}

function shapesOf(schema: z.ZodType): unknown {
  return JSON.parse(
    JSON.stringify(z.toJSONSchema(schema, { unrepresentable: 'any', io: 'input' })),
  );
}

/** The differences, from an earlier schema to today's, that would break an older peer. */
function breakingChanges(base: unknown, current: unknown, label: string): string[] {
  const before = new Map<string, { enum?: unknown; const?: unknown; required?: string[] }>();
  const after = new Map<string, { enum?: unknown; const?: unknown; required?: string[] }>();
  walk(base, '', before);
  walk(current, '', after);
  const out: string[] = [];
  for (const [at, now] of after) {
    const was = before.get(at);
    if (
      now.enum !== undefined &&
      was?.enum !== undefined &&
      JSON.stringify(now.enum) !== JSON.stringify(was.enum)
    ) {
      out.push(
        `${label}${at}: closed list changed (${JSON.stringify(was.enum)} → ${JSON.stringify(now.enum)})`,
      );
    }
    if (
      now.const !== undefined &&
      was?.const !== undefined &&
      JSON.stringify(now.const) !== JSON.stringify(was.const)
    ) {
      out.push(`${label}${at}: constant changed`);
    }
    if (now.required && was?.required) {
      const added = now.required.filter((field) => !was.required!.includes(field));
      if (added.length > 0) out.push(`${label}${at}: required field(s) added ${added.join(', ')}`);
    }
  }
  return out;
}

describe('protocol 1.2: compatible with v1.0 and v1.1', () => {
  it.each(EARLIER)('no v%s method disappears', (_version, { methods }) => {
    expect([...CORE_REQUESTS]).toEqual(expect.arrayContaining(methods.coreRequests));
    expect([...CORE_NOTIFICATIONS]).toEqual(expect.arrayContaining(methods.coreNotifications));
    expect([...PLUGIN_REQUESTS]).toEqual(expect.arrayContaining(methods.pluginRequests));
    expect([...PLUGIN_NOTIFICATIONS]).toEqual(expect.arrayContaining(methods.pluginNotifications));
  });

  it('the only new method since v1.1 is ai.chatWithEffort', () => {
    expect(CORE_REQUESTS.filter((method) => !V1_1.methods.coreRequests.includes(method))).toEqual([
      'ai.chatWithEffort',
    ]);
    expect([...CORE_NOTIFICATIONS]).toEqual(V1_1.methods.coreNotifications);
    expect([...PLUGIN_REQUESTS]).toEqual(V1_1.methods.pluginRequests);
    expect([...PLUGIN_NOTIFICATIONS]).toEqual(V1_1.methods.pluginNotifications);
  });

  it.each(EARLIER)('no closed list of v%s changes and no required field appears', (_v, base) => {
    const breaks: string[] = [];
    for (const [method, pair] of Object.entries(base.requests)) {
      const current = REQUEST_SCHEMAS[method as RequestMethod];
      breaks.push(...breakingChanges(pair.params, shapesOf(current.params), `${method}.params`));
      breaks.push(...breakingChanges(pair.result, shapesOf(current.result), `${method}.result`));
    }
    for (const [method, schema] of Object.entries(base.notifications)) {
      breaks.push(
        ...breakingChanges(
          schema,
          shapesOf(NOTIFICATION_SCHEMAS[method as keyof typeof NOTIFICATION_SCHEMAS]),
          method,
        ),
      );
    }
    // The manifest: an earlier manifest stays readable (no extra required field).
    breaks.push(
      ...breakingChanges(base.manifest, shapesOf(manifestSchema), 'manifest').filter((line) =>
        line.includes(': required field'),
      ),
    );
    expect(breaks).toEqual([]);
  });

  it.each(V1_0_MESSAGES.map((m) => [`${m.method}.${m.side}`, m] as const))(
    "a 1.0 message passes today's schemas: %s",
    (_name, message) => {
      const schema = REQUEST_SCHEMAS[message.method][message.side];
      expect(schema.safeParse(message.value).success).toBe(true);
      // And the oracle does accept its own messages.
      expect(
        (message.side === 'params' ? oldParams : oldResult)(message.method, message.value).ok,
      ).toBe(true);
    },
  );

  it.each(V1_1_MESSAGES.map((m) => [`${m.method}.${m.side}`, m] as const))(
    'a 1.1 message passes the schemas of a 1.0 peer: %s',
    (_name, message) => {
      const schema = REQUEST_SCHEMAS[message.method as RequestMethod][message.side];
      expect(schema.safeParse(message.value).success).toBe(true);
      const old = (message.side === 'params' ? oldParams : oldResult)(
        message.method,
        message.value,
      );
      expect(old.errors ?? null).toBeNull();
      expect(old.ok).toBe(true);
    },
  );

  it.each(
    EARLIER.flatMap(([version, base]) =>
      V1_2_MESSAGES.map((m) => [version, `${m.method}.${m.side}`, base, m] as const),
    ),
  )('a 1.2 message passes the schemas of a %s peer: %s', (_version, _name, base, message) => {
    const schema = REQUEST_SCHEMAS[message.method as RequestMethod][message.side];
    expect(schema.parse(message.value)).toEqual(message.value);
    const old = oldAccepts(base.requests[message.method][message.side], message.value);
    expect(old.errors ?? null).toBeNull();
    expect(old.ok).toBe(true);
  });

  it('a level outside the three of ai.chat is refused there, by every version', () => {
    const value = {
      connectionId: 'c',
      model: 'm',
      request: { ...CHAT_REQUEST, reasoningEffort: 'xhigh' },
    };
    for (const [, base] of EARLIER)
      expect(oldAccepts(base.requests['ai.chat'].params, value).ok).toBe(false);
    expect(REQUEST_SCHEMAS['ai.chat'].params.safeParse(value).success).toBe(false);
    expect(REQUEST_SCHEMAS['ai.chatWithEffort'].params.safeParse(value).success).toBe(true);
  });

  it('the oracle does reject what a 1.0 peer would reject (a new key in `sources`)', () => {
    const broken = {
      models: [
        {
          id: 'm',
          displayName: 'M',
          capabilities: V1_CAPS,
          origin: 'declared',
          sources: { imageGeneration: 'declared' },
        },
      ],
    };
    expect(oldResult('ai.listModels', broken).ok).toBe(false);
    expect(REQUEST_SCHEMAS['ai.listModels'].result.safeParse(broken).success).toBe(false);
  });

  it('a manifest that targets the protocol (`protocol`) is readable only by a 1.1 host: the manifest is read strictly', () => {
    // A host that predates `protocol` cannot judge the compatibility it expresses:
    // refusing such a manifest there is intended.
    const manifest = {
      format: 'synaplug/1',
      id: 'acme.new',
      version: '1.0.0',
      publisher: { id: 'acme', name: 'Acme' },
      name: { en: 'New' },
      protocol: '^1.1.0',
      entry: { runtime: 'node', main: 'dist/main.js' },
      capabilities: [{ family: 'ai.chat', version: 1 }],
      connection: { multiple: false, fields: [] },
      permissions: { network: [], oauth: false, storage: false },
      files: [{ path: 'dist/main.js', sha256: 'a'.repeat(64), size: 10 }],
    };
    expect(oldAccepts(BASE.manifest, manifest).ok).toBe(false);
    expect(readManifest(manifest, TEST_HOST)).toMatchObject({ ok: true });
  });

  it('a manifest written for v1.0 stays valid', () => {
    const manifest = {
      format: 'synaplug/1',
      id: 'acme.old',
      version: '1.0.0',
      publisher: { id: 'acme', name: 'Acme' },
      name: { en: 'Old' },
      products: { 'test-host': { api: '^1.0.0' } },
      entry: { runtime: 'node', main: 'dist/main.js' },
      capabilities: [{ family: 'ai.chat', version: 1, features: ['tools'] }],
      connection: { multiple: false, fields: [] },
      permissions: { network: ['https://api.example.com'], oauth: false, storage: true },
      files: [{ path: 'dist/main.js', sha256: 'a'.repeat(64), size: 10 }],
    };
    expect(oldAccepts(BASE.manifest, manifest).ok).toBe(true);
    expect(readManifest(manifest, TEST_HOST)).toMatchObject({
      ok: true,
      families: [{ family: 'ai.chat', version: 1 }],
    });
  });
});
