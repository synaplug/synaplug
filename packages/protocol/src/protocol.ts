/**
 * Synaplug protocol v1 messages: the base shared by every Synaplug host, the
 * `ai.chat` v1 family and the `design.mockup` v1 family (`mockup.ts`).
 * Protocol 1.1 adds image generation (`imageGeneration.ts`), protocol 1.2 adds
 * `ai.chatWithEffort` and the evidence of a model entry (`modelEvidence.ts`),
 * without breaking anything.
 *
 * Compatibility rule: an older peer validates every message against its own
 * schemas, and a message that fails them is a fault. An addition can therefore
 * only be an OPTIONAL field or a new method (an older peer answers
 * `METHOD_NOT_FOUND`); never an extra value in a closed list, nor an extra
 * required field. `test/protocolCompat.test.ts` checks this against the frozen
 * copies of v1.0 and v1.1.
 *
 * Every message is validated against these schemas on the host side AND on the
 * connector side; an invalid message is a fault of the peer that sent it. The schemas are
 * frozen by `test/protocolFreeze.test.ts`: any breaking change bumps the host's
 * major API version (`ManifestProduct.api`, `manifest.ts`).
 *
 * Pure module: depends only on `zod` and its sibling files.
 */

import { z } from 'zod';
import { IMAGE_REQUEST_SCHEMAS, imageGenerationCapabilitySchema } from './imageGeneration.js';
import { MOCKUP_REQUEST_SCHEMAS } from './mockup.js';

/**
 * The protocol major number: `1`. The `protocol` member of the `initialize`
 * params must be this literal: a connector built on this package refuses any
 * other value with `INVALID_PARAMS`. The major of
 * {@link SYNAPLUG_PROTOCOL_API} follows it.
 */
export const SYNAPLUG_PROTOCOL = 1 as const;

/**
 * The protocol API version this code implements (semver): a manifest targets it
 * through its `protocol` range. The major follows `SYNAPLUG_PROTOCOL`; the minor
 * is bumped by every compatible addition.
 *
 * A host tells the version it implements in `initialize.params.protocolVersion`
 * (absent: `1.0.0`); {@link judgeCompatibility} uses this constant when the
 * host's {@link ManifestProduct} gives no `protocol` of its own.
 */
export const SYNAPLUG_PROTOCOL_API = '1.2.0' as const;

// ── Methods ───────────────────────────────────────────────────────────────────

/**
 * Calls from the host to the connector (requests, with a response).
 *
 * In the code, "core" names the host. A connector's {@link RpcPeer} accepts
 * these requests (`accepts.requests`). Each one has its params and result
 * schemas in {@link REQUEST_SCHEMAS}. The 1.1 additions are `ai.generateImage`,
 * `ai.editImage`, `mockup.openTurn`, `mockup.importImage`,
 * `mockup.testConnection` and `mockup.extension`. The 1.2 addition is
 * `ai.chatWithEffort`.
 */
export const CORE_REQUESTS = [
  'initialize',
  '$/ping',
  'shutdown',
  'ai.listModels',
  'ai.testConnection',
  'ai.probeModel',
  'ai.chat',
  // Protocol 1.2: a conversation with an explicit, advertised reasoning effort.
  'ai.chatWithEffort',
  // Protocol 1.1: image generation, a capability of an `ai.chat` model (`imageGeneration.ts`).
  'ai.generateImage',
  'ai.editImage',
  // design.mockup v1 family (`mockup.ts`).
  'mockup.generate',
  'mockup.edit',
  'mockup.applyDesignSystem',
  'mockup.newRemoteProject',
  'mockup.recover',
  // Protocol 1.1: turn, image import, connection test, provider-specific actions.
  'mockup.openTurn',
  'mockup.importImage',
  'mockup.testConnection',
  'mockup.extension',
] as const;

/**
 * Notifications from the host to the connector (no response).
 *
 * A connector's {@link RpcPeer} accepts them (`accepts.notifications`). Each
 * one has its params schema in {@link NOTIFICATION_SCHEMAS}. The reference
 * peer also sends `$/cancelRequest` from the connector to the host, although
 * it is listed here only.
 */
export const CORE_NOTIFICATIONS = ['connections.changed', '$/cancelRequest'] as const;

/**
 * Calls from the connector to the host.
 *
 * In the code, "plugin" names the connector. A host's {@link RpcPeer} accepts
 * these requests (`accepts.requests`), and serves one only once a handler is
 * registered for it. `host.oauth.authorize` is reserved: nothing in this
 * package serves it.
 */
export const PLUGIN_REQUESTS = [
  'host.secrets.get',
  'host.secrets.set',
  'host.oauth.authorize',
] as const;

/**
 * Notifications from the connector to the host.
 *
 * A host's {@link RpcPeer} accepts them (`accepts.notifications`). Each one has
 * its params schema in {@link NOTIFICATION_SCHEMAS}.
 */
export const PLUGIN_NOTIFICATIONS = ['ai.delta', '$/progress', 'host.log', 'host.netlog'] as const;

/** A member of {@link CORE_REQUESTS}: a request from the host to the connector. */
export type CoreRequestMethod = (typeof CORE_REQUESTS)[number];
/** A member of {@link PLUGIN_REQUESTS}: a request from the connector to the host. */
export type PluginRequestMethod = (typeof PLUGIN_REQUESTS)[number];

// ── Limits ────────────────────────────────────────────────────────────────────

/**
 * The named bounds of the base messages and of the `ai.chat` family. Other
 * bounds are written inline in the schemas. String lengths are counted in
 * characters, that is Unicode code points (as zod counts them), never in
 * bytes.
 */
export const PROTOCOL_LIMITS = {
  /**
   * One `provider_state` per message (measured in string length, not bytes).
   *
   * The maximum length of the `data` string of one `provider_state` content
   * block: 262,144 (256 × 1,024) characters (Unicode code points), despite
   * the name. The schema does not limit the number of `provider_state` blocks
   * in a message.
   */
  providerStateBytes: 256 * 1024,
  /**
   * One base64 image in a message (at most 25 MiB once decoded).
   *
   * The maximum length of the base64 `data` of one `image` content block:
   * 34,952,538 characters, that is `Math.ceil((25 × 1,024 × 1,024 × 4) / 3) + 4`,
   * the base64 length of a 25 MiB image plus 4.
   */
  imageBase64Chars: Math.ceil((25 * 1024 * 1024 * 4) / 3) + 4,
  /**
   * Maximum length of `systemPrompt`, of the `text` of a `text` block and of
   * the `content` of a `tool_result` block: 4,194,304 (4 × 1,024 × 1,024)
   * characters (Unicode code points).
   */
  textChars: 4 * 1024 * 1024,
  /** Maximum number of `messages` in one `ai.chat` request: 2,000 elements. */
  messages: 2_000,
  /** Maximum number of `tools` in one `ai.chat` request: 256 elements. */
  tools: 256,
  /**
   * Maximum number of `models` in an `ai.listModels` result: 2,000 elements;
   * also the maximum `modelCount` of an `ai.testConnection` result.
   */
  models: 2_000,
  /** Maximum length of the `message` of `host.log`: 4,096 characters (Unicode code points). */
  logMessageChars: 4_096,
  /**
   * Maximum length of a secret value (`host.secrets.get` result,
   * `host.secrets.set` params, `secrets` of a connection draft): 65,536
   * (64 × 1,024) characters (Unicode code points).
   */
  secretChars: 64 * 1024,
  /**
   * Maximum length of a connection or model identifier (`id` of a connection
   * view and of a model entry, `connectionId`, `model`): 256 characters
   * (Unicode code points), with a minimum of 1.
   */
  idChars: 256,
} as const;

const id = z.string().min(1).max(PROTOCOL_LIMITS.idChars);
const text = z.string().max(PROTOCOL_LIMITS.textChars);
const localized = z.record(z.string().min(2).max(8), z.string().max(512));

// ── Base ──────────────────────────────────────────────────────────────────────

/**
 * A connection as the connector sees it: never its secrets.
 *
 * Carried by `initialize` and `connections.changed`. The schema does not tie
 * the `settings` keys or the `secretsSet` names to the fields the manifest
 * declares, and does not require `secretsSet` items to be unique.
 */
export const connectionViewSchema = z.object({
  /**
   * The connection identifier, 1 to 256 characters
   * (`PROTOCOL_LIMITS.idChars`): the `connectionId` of family requests and of
   * `host.secrets.*`.
   */
  id,
  /** The connection name, 1 to 200 characters. */
  name: z.string().min(1).max(200),
  /**
   * Values of the non-secret fields declared in the manifest's `connection.fields`.
   * Keys at most 64 characters; values a string of at most 4,096 characters, a
   * number or a boolean. Fields of type `secret` never appear here.
   */
  settings: z.record(z.string().max(64), z.union([z.string().max(4_096), z.number(), z.boolean()])),
  /**
   * Names of the secret fields for which the host has a stored value.
   * At most 32 items, each at most 64 characters. The values themselves are
   * read with `host.secrets.get`.
   */
  secretsSet: z.array(z.string().max(64)).max(32),
});
/** Inferred type of {@link connectionViewSchema}. */
export type ConnectionView = z.infer<typeof connectionViewSchema>;

/**
 * The params of `initialize`, the first exchange of a session: the host
 * introduces itself and hands over the connector's connections.
 *
 * Nothing in the code states that `initialize` comes first or only once.
 */
export const initializeParamsSchema = z.object({
  /**
   * The protocol major: the literal `1` ({@link SYNAPLUG_PROTOCOL}). Any
   * other value fails the schema, so a 1.x connector refuses a host of
   * another major with `INVALID_PARAMS`.
   */
  protocol: z.literal(SYNAPLUG_PROTOCOL),
  /**
   * Protocol 1.1: the protocol API version the host implements; when absent, `1.0.0`.
   * Pattern `^\d{1,6}\.\d{1,6}\.\d{1,6}$`: three components of 1 to 6 digits,
   * no prerelease or build suffix.
   */
  protocolVersion: z
    .string()
    .regex(/^\d{1,6}\.\d{1,6}\.\d{1,6}$/)
    .optional(),
  /**
   * The host application. `id` and `api` mirror the fields of the same name
   * of {@link ManifestProduct}, the description a host gives of itself when it
   * checks a manifest; `ManifestProduct` has no counterpart for `version`.
   */
  product: z.object({
    /** The host identifier, 1 to 64 characters. */
    id: z.string().min(1).max(64),
    /**
     * The connector API version of this host, at most 32 characters (may be
     * empty). Its format is not checked here.
     */
    api: z.string().max(32),
    /** The host version, at most 64 characters (may be empty). Its format is not checked here. */
    version: z.string().max(64),
  }),
  /** The host's locale, 2 to 16 characters. Its format is not checked (no BCP 47 check). */
  locale: z.string().min(2).max(16),
  /**
   * Family names, at most 16 items of at most 64 characters each. Which
   * families the host lists is not specified, and the names are not checked
   * against a list of known families.
   */
  families: z.array(z.string().max(64)).max(16),
  /**
   * Host settings: keys at most 128 characters, values any JSON value. Their
   * content and purpose are not specified.
   */
  settings: z.record(z.string().max(128), z.unknown()),
  /** The connector's connections ({@link connectionViewSchema}), at most 256 items. */
  connections: z.array(connectionViewSchema).max(256),
});
/** Inferred type of {@link initializeParamsSchema}. */
export type InitializeParams = z.infer<typeof initializeParamsSchema>;

/**
 * The result of `initialize`: the families the connector serves and what it
 * observes about its sandbox. The connector does not report its own protocol
 * version here.
 */
export const initializeResultSchema = z.object({
  /**
   * Family name and version pairs, at most 16 items: `family` at most 64
   * characters, `version` a strictly positive integer. Which families the
   * connector returns, and what the host does when one it expects is missing,
   * are not specified.
   */
  families: z
    .array(z.object({ family: z.string().max(64), version: z.number().int().positive() }))
    .max(16),
  /** The version of the connector runtime, at most 64 characters, in a free format. */
  sdkVersion: z.string().max(64),
  /**
   * What the process observes about its own sandbox, checked on every launch:
   * whether the Node.js permission model is active (`permission`). What a host
   * does when it is `false` is not specified.
   */
  sandbox: z.object({ permission: z.boolean() }),
  /**
   * Protocol 1.2: `true` when the connector implements `ai.chatWithEffort`.
   * Absent or `false`: the host never sends that method.
   */
  extendedReasoningEffort: z.boolean().optional(),
});
/** Inferred type of {@link initializeResultSchema}. */
export type InitializeResult = z.infer<typeof initializeResultSchema>;

/**
 * The params of `connections.changed`, a notification from the host to the
 * connector. Whether `connections` is the complete current list or only the
 * changed connections, and which events trigger it, are not specified.
 */
export const connectionsChangedParamsSchema = z.object({
  /** Connection views ({@link connectionViewSchema}), at most 256 items. */
  connections: z.array(connectionViewSchema).max(256),
});
/**
 * The params of `$/cancelRequest`: the request to cancel. On the receiving
 * side, the reference peer aborts the signal of the request being served with
 * that id, and ignores an id that matches none.
 */
export const cancelRequestParamsSchema = z.object({
  /**
   * The `id` of the request to cancel: an integer, or a string of at most 64
   * characters. Unlike {@link rpcIdSchema}, the empty string is accepted;
   * no request can carry it.
   */
  id: z.union([z.number().int(), z.string().max(64)]),
});
/**
 * The result of `$/ping` (whose params must be omitted): `{ "ok": true }`,
 * where `ok` is always the literal `true`.
 */
export const pingResultSchema = z.object({ ok: z.literal(true) });
/**
 * The params of `$/progress`, a notification from the connector to the host
 * about a host request in progress. Which requests may report progress, and
 * whether `fraction` must grow, are not specified.
 */
export const progressParamsSchema = z.object({
  /**
   * The `id` of the host request in progress: an integer, or a string of at
   * most 64 characters (the empty string is accepted).
   */
  id: z.union([z.number().int(), z.string().max(64)]),
  /** A progress message, at most 512 characters. */
  message: z.string().max(512).optional(),
  /** The fraction done, from 0 to 1 inclusive. */
  fraction: z.number().min(0).max(1).optional(),
});

/**
 * The params of `host.secrets.get`: reads the stored value of one secret
 * field of one connection.
 */
export const secretsGetParamsSchema = z.object({
  /** The `id` of a connection view, 1 to 256 characters (`PROTOCOL_LIMITS.idChars`). */
  connectionId: id,
  /** The `id` of a connection field, 1 to 64 characters. */
  field: z.string().min(1).max(64),
});
/**
 * The result of `host.secrets.get`. When the host answers `null` rather than
 * an error is not specified.
 */
export const secretsGetResultSchema = z.object({
  /** The secret value, at most 65,536 characters (`PROTOCOL_LIMITS.secretChars`), or `null`. */
  value: z.string().max(PROTOCOL_LIMITS.secretChars).nullable(),
});
/**
 * The params of `host.secrets.set` (result `null`): writes the value of one
 * secret field of one connection.
 */
export const secretsSetParamsSchema = z.object({
  /** The `id` of a connection view, 1 to 256 characters (`PROTOCOL_LIMITS.idChars`). */
  connectionId: id,
  /** The `id` of a connection field, 1 to 64 characters. */
  field: z.string().min(1).max(64),
  /**
   * The value, at most 65,536 characters (`PROTOCOL_LIMITS.secretChars`), or
   * `null`. The member is required: `null` must be written explicitly. The
   * meaning of `null` (erasing the stored value or not) is not specified.
   */
  value: z.string().max(PROTOCOL_LIMITS.secretChars).nullable(),
});

/**
 * The params of `host.oauth.authorize` (result `null`). The method is
 * reserved: its schemas are part of the wire contract, but nothing in this
 * package serves it, and the authorization flow is not specified. The schema
 * checks neither the form nor the scheme of the URLs.
 */
export const oauthAuthorizeParamsSchema = z.object({
  /** The authorization URL, at most 2,048 characters. */
  authorizeUrl: z.string().max(2_048),
  /** The token URL, at most 2,048 characters. */
  tokenUrl: z.string().max(2_048),
  /** The client identifier, at most 512 characters. */
  clientId: z.string().max(512),
  /** The scopes, at most 64 items of at most 256 characters each. */
  scopes: z.array(z.string().max(256)).max(64),
  /** Always the literal `loopback`; what it implies is not specified. */
  redirect: z.literal('loopback'),
});

/** The levels of a `host.log` line, a closed list: `debug`, `info`, `warn`, `error`. */
export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;
/**
 * The params of `host.log`: a structured log line from the connector. What the
 * host does with it is not specified.
 */
export const hostLogParamsSchema = z.object({
  /** One of {@link LOG_LEVELS}. */
  level: z.enum(LOG_LEVELS),
  /** A code, at most 128 characters (may be empty); its meaning and format are not specified. */
  code: z.string().max(128),
  /** The message, at most 4,096 characters (`PROTOCOL_LIMITS.logMessageChars`). */
  message: z.string().max(PROTOCOL_LIMITS.logMessageChars).optional(),
  /**
   * Structured fields: keys at most 64 characters; values a string of at most
   * 1,024 characters, a number, a boolean or `null`.
   */
  fields: z
    .record(z.string().max(64), z.union([z.string().max(1_024), z.number(), z.boolean(), z.null()]))
    .optional(),
});
/** Inferred type of {@link hostLogParamsSchema}. */
export type HostLogParams = z.infer<typeof hostLogParamsSchema>;

/**
 * A network call made by the connector, reported by a connector runtime that
 * implements a network guard, when the host asks for it (UI testing only,
 * `SYNAPLUG_NET_GUARD=loopback`): outside the loopback interface, the call is
 * refused. This guard is a testing aid, not a defence against a malicious
 * connector.
 *
 * The params of `host.netlog`. The guard belongs to the connector runtime,
 * which is not part of this package.
 */
export const hostNetlogParamsSchema = z.object({
  /** The API through which the call was made: always the literal `fetch`. */
  api: z.literal('fetch'),
  /** The HTTP method, at most 16 characters. */
  method: z.string().max(16),
  /** The URL called, at most 2,048 characters. */
  url: z.string().max(2_048),
  /** Whether the guard let the call through. */
  allowed: z.boolean(),
});
/** Inferred type of {@link hostNetlogParamsSchema}. */
export type HostNetlogParams = z.infer<typeof hostNetlogParamsSchema>;

// ── ai.chat v1 family ─────────────────────────────────────────────────────────

const cacheControl = z.object({ type: z.literal('ephemeral') }).optional();

/**
 * A content block of a chat message or of an `ai.chat` result: a union
 * discriminated by `type` (`text`, `image`, `tool_use`, `tool_result`,
 * `provider_state`). Every block accepts an optional `cache_control`,
 * `{ "type": "ephemeral" }`; what it asks of the connector is not specified.
 */
export const contentBlockSchema = z.discriminatedUnion('type', [
  // A text block: `text` is at most 4,194,304 characters (`PROTOCOL_LIMITS.textChars`).
  z.object({ type: z.literal('text'), text, cache_control: cacheControl }),
  z.object({
    /** An image block. */
    type: z.literal('image'),
    /**
     * The image: `type` is the literal `base64`; `mediaType` is `image/png`,
     * `image/jpeg`, `image/gif` or `image/webp`; `data` is the image in base64,
     * at most 34,952,538 characters (`PROTOCOL_LIMITS.imageBase64Chars`). The
     * schema checks neither the base64 nor that the bytes match `mediaType`.
     */
    source: z.object({
      /** Always the literal `base64`. */
      type: z.literal('base64'),
      /** `image/png`, `image/jpeg`, `image/gif` or `image/webp`. */
      mediaType: z.enum(['image/png', 'image/jpeg', 'image/gif', 'image/webp']),
      /**
       * The image in base64, at most 34,952,538 characters
       * (`PROTOCOL_LIMITS.imageBase64Chars`).
       */
      data: z.string().max(PROTOCOL_LIMITS.imageBase64Chars),
    }),
    /** Optional: `{ "type": "ephemeral" }`. */
    cache_control: cacheControl,
  }),
  z.object({
    /** A call to a tool, made by the model. */
    type: z.literal('tool_use'),
    /** The call identifier, 1 to 256 characters. */
    id: z.string().min(1).max(256),
    /** The name of the tool called, 1 to 256 characters. */
    name: z.string().min(1).max(256),
    /** The call arguments: any JSON object (not an array). */
    input: z.record(z.string(), z.unknown()),
    /** Optional: `{ "type": "ephemeral" }`. */
    cache_control: cacheControl,
  }),
  z.object({
    /** The result of a tool call, given back to the model. */
    type: z.literal('tool_result'),
    /** The `id` of the `tool_use` it answers, 1 to 256 characters. */
    tool_use_id: z.string().min(1).max(256),
    /** The result, as text, at most 4,194,304 characters (`PROTOCOL_LIMITS.textChars`). */
    content: text,
    /** `true`: the tool failed. The meaning of an absent value is not stated. */
    is_error: z.boolean().optional(),
    /** Optional: `{ "type": "ephemeral" }`. */
    cache_control: cacheControl,
  }),
  z.object({
    /** An opaque piece of provider state, kept in the conversation. */
    type: z.literal('provider_state'),
    /** The provider, 1 to 128 characters. */
    provider: z.string().min(1).max(128),
    /**
     * The state, at most 262,144 characters (`PROTOCOL_LIMITS.providerStateBytes`,
     * counted in characters despite its name); may be empty. Its format is not
     * specified.
     */
    data: z.string().max(PROTOCOL_LIMITS.providerStateBytes),
    /** Optional: `{ "type": "ephemeral" }`. */
    cache_control: cacheControl,
  }),
]);
/** Inferred type of {@link contentBlockSchema}. */
export type ContentBlock = z.infer<typeof contentBlockSchema>;

/**
 * A message of the conversation of an `ai.chat` request. There is no `system`
 * role: system instructions travel in `request.systemPrompt`.
 */
export const chatMessageSchema = z.object({
  /** Who wrote the message: `user` or `assistant`. */
  role: z.enum(['user', 'assistant']),
  /** The message content ({@link contentBlockSchema}), at most 4,096 blocks; may be empty. */
  content: z.array(contentBlockSchema).max(4_096),
});
/** Inferred type of {@link chatMessageSchema}. */
export type ChatMessage = z.infer<typeof chatMessageSchema>;

/** A tool the model may call. */
export const toolSchema = z.object({
  /** The tool name, as used in `tool_use`, 1 to 256 characters. */
  name: z.string().min(1).max(256),
  /** What the tool does, at most 65,536 characters; may be empty. */
  description: z.string().max(65_536),
  /**
   * The schema of the tool's `input`: any JSON object. Its JSON Schema
   * dialect is not specified.
   */
  inputSchema: z.record(z.string(), z.unknown()),
});

/**
 * How the model must use the tools: one of the strings `auto`, `required` or
 * `none`, or `{ "type": "function", "name": … }` naming one function (name 1
 * to 256 characters). `required` and a named function are "forced" tool
 * choices, which the model capability `forcedToolChoice` covers.
 */
export const toolChoiceSchema = z.union([
  z.enum(['auto', 'required', 'none']),
  z.object({ type: z.literal('function'), name: z.string().min(1).max(256) }),
]);

/** The request, typed field by field (no untyped `parameters` bag). */
export const chatRequestSchema = z.object({
  /** A label chosen by the host, at most 64 characters; no further meaning is defined. */
  agentType: z.string().max(64).optional(),
  /**
   * The system instructions, at most 4,194,304 characters
   * (`PROTOCOL_LIMITS.textChars`); may be empty.
   */
  systemPrompt: text,
  /**
   * The conversation ({@link chatMessageSchema}), at most 2,000 messages
   * (`PROTOCOL_LIMITS.messages`); may be empty.
   */
  messages: z.array(chatMessageSchema).max(PROTOCOL_LIMITS.messages),
  /** The tools the model may call ({@link toolSchema}), at most 256 (`PROTOCOL_LIMITS.tools`). */
  tools: z.array(toolSchema).max(PROTOCOL_LIMITS.tools).optional(),
  /** How the model must use the tools ({@link toolChoiceSchema}). */
  toolChoice: toolChoiceSchema.optional(),
  /**
   * The reasoning effort asked of the model: `low`, `medium` or `high`. The
   * model capability `reasoningEffort` tells whether the connector forwards it.
   */
  reasoningEffort: z.enum(['low', 'medium', 'high']).optional(),
  /** A key for the provider's prompt cache, at most 256 characters. */
  promptCacheKey: z.string().max(256).optional(),
  /** The sampling temperature, from 0 to 2. */
  temperature: z.number().min(0).max(2).optional(),
  /**
   * The maximum length of the answer, an integer from 1 to 1,000,000; its
   * unit is not stated in the schema.
   */
  maxTokens: z.number().int().positive().max(1_000_000).optional(),
  /** `true`: stream the answer with `ai.delta` notifications. */
  stream: z.boolean(),
});
/** Inferred type of {@link chatRequestSchema}. */
export type ChatRequest = z.infer<typeof chatRequestSchema>;

/**
 * What an `ai.chat` call consumed. Token counts are integers ≥ 0.
 *
 * `inputTokens` includes the cache tokens (`cacheReadInputTokens` and
 * `cacheCreationInputTokens`) unless `inputExcludesCache` is `true`, which is
 * how {@link estimateChatCost} reads the counters.
 */
export const usageSchema = z.object({
  /** Input tokens, cache tokens included unless `inputExcludesCache` is `true`. */
  inputTokens: z.number().int().nonnegative(),
  /** Output tokens. */
  outputTokens: z.number().int().nonnegative(),
  /** Input tokens written to the prompt cache. */
  cacheCreationInputTokens: z.number().int().nonnegative().optional(),
  /** Input tokens read from the prompt cache. */
  cacheReadInputTokens: z.number().int().nonnegative().optional(),
  /** Reasoning tokens. Whether they are part of `outputTokens` is not stated. */
  reasoningTokens: z.number().int().nonnegative().optional(),
  /**
   * Only `true`: `inputTokens` does not include the cache tokens. `false` is
   * invalid: a connector omits the field instead.
   */
  inputExcludesCache: z.literal(true).optional(),
  /**
   * Protocol 1.1: the price of the call, if known. Absent is not zero: the host never makes it up.
   * In US dollars, from 0 to 1,000,000. It takes precedence over any estimate
   * from the model's declared price.
   */
  priceUsd: z.number().nonnegative().max(1_000_000).optional(),
});

/**
 * The result of `ai.chat`: a single assistant turn. When `finishReason` is
 * `tool_use`, `content` holds the `tool_use` blocks.
 */
export const chatResultSchema = z.object({
  /** The model's answer ({@link contentBlockSchema}), at most 4,096 blocks. */
  content: z.array(contentBlockSchema).max(4_096),
  /**
   * Why the model stopped: `stop`, `tool_use` or `max_tokens`. The meaning of
   * an absent value is not specified.
   */
  finishReason: z.enum(['stop', 'tool_use', 'max_tokens']).optional(),
  /** Absent ≠ 0: a connector that does not know the usage does not make it up. */
  usage: usageSchema.optional(),
});
/** Inferred type of {@link chatResultSchema}. */
export type ChatResult = z.infer<typeof chatResultSchema>;

/**
 * The params of `ai.delta`, a notification from the connector to the host: a
 * fragment of the answer to an `ai.chat` request being served. The final
 * answer still comes as the `ai.chat` result.
 */
export const deltaParamsSchema = z.object({
  /**
   * The JSON-RPC `id` of the `ai.chat` request: an integer, or a string of at
   * most 64 characters (the empty string is accepted, though no request can
   * carry it).
   */
  id: z.union([z.number().int(), z.string().max(64)]),
  /**
   * The kind of fragment: `delta` (the answer text) or `thinking` (the
   * model's reasoning, as text).
   */
  type: z.enum(['delta', 'thinking']),
  /** The fragment, at most 1,048,576 characters; may be empty. */
  text: z.string().max(1_048_576),
});
/** Inferred type of {@link deltaParamsSchema}. */
export type DeltaParams = z.infer<typeof deltaParamsSchema>;

/**
 * Provider error classes (common provider failure classes, plus exhausted credit).
 *
 * The values of `ProviderErrorData.kind`. Each class is defined by its name
 * only. For image generation, a moderation refusal has no class of its own:
 * the connector returns `INVALID_REQUEST` with `providerCode:
 * 'content_policy_violation'`. {@link connectionStateOfFailure} turns a class
 * into a connection state.
 */
export const PROVIDER_ERROR_KINDS = [
  'RATE_LIMIT',
  'QUOTA_EXHAUSTED',
  'CREDIT_EXHAUSTED',
  'SERVER_ERROR',
  'CONTEXT_OVERFLOW',
  'STREAM_INTERRUPTED',
  'AUTH_ERROR',
  'INVALID_REQUEST',
  'NETWORK_ERROR',
  'TIMEOUT',
  'MODEL_NOT_FOUND',
  'UNKNOWN',
] as const;
/** A member of {@link PROVIDER_ERROR_KINDS}. */
export type ProviderErrorKind = (typeof PROVIDER_ERROR_KINDS)[number];

/**
 * The `data` of a JSON-RPC error of code `PROVIDER_ERROR`: the provider
 * refused the call or failed. The reference peer does not validate `data`
 * against this schema.
 */
export const providerErrorDataSchema = z.object({
  /** The class of the failure: one of {@link PROVIDER_ERROR_KINDS}. */
  kind: z.enum(PROVIDER_ERROR_KINDS),
  /** The status code returned by the provider, an integer from 100 to 599. */
  status: z.number().int().min(100).max(599).optional(),
  /**
   * Response headers of the provider: names at most 128 characters, values at
   * most 1,024 characters. The number of entries is not bounded.
   */
  headers: z.record(z.string().max(128), z.string().max(1_024)).optional(),
  /** Response body of the provider, at most 16,384 characters. */
  body: z.string().max(16_384).optional(),
  /** How long to wait before retrying, an integer ≥ 0, in milliseconds. */
  retryAfterMs: z.number().int().nonnegative().optional(),
  /** The provider's own error code, the short detail, at most 128 characters. */
  providerCode: z.string().max(128).optional(),
});
/** Inferred type of {@link providerErrorDataSchema}. */
export type ProviderErrorData = z.infer<typeof providerErrorDataSchema>;

/**
 * Protocol 1.1: the price of a text model, in US dollars per million tokens, as
 * declared by the connector. An ESTIMATE before the call (for the host's
 * budget), never a contract: the observed price (`usage.priceUsd`) takes
 * precedence. Some providers bill cache writes separately.
 *
 * Every price is a number from 0 to 100,000. {@link estimateChatCost} is the
 * reference reading of it.
 */
export const modelPricingSchema = z.object({
  /** The price of one million input tokens, 0 to 100,000 US dollars. */
  inputPerMTokUsd: z.number().nonnegative().max(100_000),
  /** The price of one million output tokens, 0 to 100,000 US dollars. */
  outputPerMTokUsd: z.number().nonnegative().max(100_000),
  /**
   * The price of one million input tokens read from the cache, 0 to 100,000
   * US dollars. When absent, {@link estimateChatCost} bills cache reads at
   * `inputPerMTokUsd`.
   */
  cachedInputPerMTokUsd: z.number().nonnegative().max(100_000).optional(),
  /**
   * The price of one million input tokens written to the cache, 0 to 100,000
   * US dollars (some providers bill cache writes separately). When absent,
   * {@link estimateChatCost} bills cache writes at `inputPerMTokUsd`.
   */
  cacheWritePerMTokUsd: z.number().nonnegative().max(100_000).optional(),
});
/** Inferred type of {@link modelPricingSchema}. */
export type ModelPricing = z.infer<typeof modelPricingSchema>;

/**
 * Protocol 1.1: `metered`, every call is billed by usage; `none`, no per-call
 * cost (e.g. a local model). Absent: unknown, treated as paid at an unknown
 * price.
 */
export const COST_PER_CALL = ['metered', 'none'] as const;

/**
 * What a model supports. It appears in a model entry, in a probe result, and
 * in the `capabilities` the host passes to `ai.chat`. The fields marked
 * "Protocol 1.1" are dropped by a 1.0 peer.
 */
export const modelCapabilitiesSchema = z.object({
  /**
   * The size of the context window, an integer ≥ 1 (tokens, by its use; the unit is
   * not stated).
   */
  contextWindow: z.number().int().positive(),
  /**
   * The maximum length of an answer, an integer ≥ 1 (tokens, by its use; the unit is
   * not stated).
   */
  maxOutput: z.number().int().positive(),
  /** The model accepts images. */
  vision: z.boolean(),
  /** The model can call tools: `yes`, `no` or `unknown`. */
  tools: z.enum(['yes', 'no', 'unknown']),
  /** Forced tool choice (`required` and a named function): `unknown` until tried. */
  forcedToolChoice: z.enum(['yes', 'no', 'unknown']),
  /** The model reasons. */
  reasoning: z.boolean(),
  /** The model has a prompt cache. */
  promptCache: z.boolean(),
  /** The model can stream its answer. */
  streaming: z.boolean(),
  /** The connector forwards the reasoning effort to the provider; when absent, it does so if `reasoning`. */
  reasoningEffort: z.boolean().optional(),
  /**
   * Protocol 1.1: the model answers with text (`ai.chat`). Absent: true. A
   * model that only produces images is `false`: the host routes no agent to
   * it.
   */
  text: z.boolean().optional(),
  /** Protocol 1.1: the model generates images (`ai.generateImage`), with these settings. */
  imageGeneration: imageGenerationCapabilitySchema.optional(),
  /** Protocol 1.1: the model's declared price (`modelPricingSchema`). */
  pricing: modelPricingSchema.optional(),
  /** Protocol 1.1: per-call cost (`COST_PER_CALL`); when absent, unknown. */
  costPerCall: z.enum(COST_PER_CALL).optional(),
});
/** Inferred type of {@link modelCapabilitiesSchema}. */
export type ModelCapabilities = z.infer<typeof modelCapabilitiesSchema>;

/**
 * The values of `ModelEntry.origin`, the origin of a whole model entry:
 * `declared`, `detected`, `manual`. How it relates to the per-field origins
 * ({@link CAPABILITY_SOURCES}) is not specified.
 */
export const CAPABILITY_ORIGINS = ['declared', 'detected', 'manual'] as const;

/**
 * The v1 capabilities whose origin is tracked in `sources`. FROZEN list:
 * `sources` is a record with closed keys, and an extra key would be rejected by
 * an older peer (connector fault). Capabilities tracked since then go through
 * `extraSources`.
 */
export const SOURCED_CAPABILITY_FIELDS_V1 = [
  'contextWindow',
  'maxOutput',
  'vision',
  'tools',
  'forcedToolChoice',
  'reasoning',
] as const;

/**
 * The capabilities whose origin is tracked field by field (`sources`, then `extraSources` since 1.1).
 * `promptCache`, `streaming` and `reasoningEffort` have no tracked origin.
 */
export const SOURCED_CAPABILITY_FIELDS = [
  ...SOURCED_CAPABILITY_FIELDS_V1,
  'imageGeneration',
  'text',
  'pricing',
  'costPerCall',
] as const;
/** A member of {@link SOURCED_CAPABILITY_FIELDS}. */
export type SourcedCapabilityField = (typeof SOURCED_CAPABILITY_FIELDS)[number];

/**
 * Where each value comes from: stated by the provider (`declared`), observed by
 * a probe (`detected`), corrected by hand (`manual`), or a fallback default
 * (`default`). A missing field counts as `declared`.
 */
export const CAPABILITY_SOURCES = ['declared', 'detected', 'manual', 'default'] as const;
/** A member of {@link CAPABILITY_SOURCES}. */
export type CapabilitySource = (typeof CAPABILITY_SOURCES)[number];
/**
 * The origin of the v1 capabilities, field by field (`sources`): keys among
 * {@link SOURCED_CAPABILITY_FIELDS_V1}, each optional, values among
 * {@link CAPABILITY_SOURCES}. Any other key is rejected.
 */
export const capabilitySourcesSchema = z.partialRecord(
  z.enum(SOURCED_CAPABILITY_FIELDS_V1),
  z.enum(CAPABILITY_SOURCES),
);
/** The origin of every tracked capability, v1 and later: an in-memory view for host and connector code, never a wire shape. */
export type CapabilitySources = Partial<Record<SourcedCapabilityField, CapabilitySource>>;

/**
 * Protocol 1.1: the origin of the capabilities tracked AFTER v1 (`imageGeneration`,
 * `text`, `pricing`, `costPerCall`), on free-form keys so that later additions get past an
 * older peer; an unknown key is ignored on read.
 *
 * Keys match `^[a-zA-Z][a-zA-Z0-9]{0,63}$` (1 to 64 characters); values are
 * among {@link CAPABILITY_SOURCES}; at most 32 keys. The 32-key bound is a
 * refinement (message `too many capabilities`) that the generated JSON Schema
 * does not express.
 */
export const extraCapabilitySourcesSchema = z
  .record(z.string().regex(/^[a-zA-Z][a-zA-Z0-9]{0,63}$/), z.enum(CAPABILITY_SOURCES))
  .refine((record) => Object.keys(record).length <= 32, 'too many capabilities');

/**
 * The merged origins, from what a message carries (`sources` and `extraSources`; `sources` wins).
 *
 * For each field of {@link SOURCED_CAPABILITY_FIELDS}, it takes
 * `sources[field]`, or else `extraSources[field]`; every other key is
 * dropped. It also reads a v1 field from `extraSources` when `sources` does
 * not name it.
 *
 * @param carrier - A model entry, a {@link CoreCapabilities} or any object
 *   with optional `sources` and `extraSources`.
 * @returns The in-memory view of the origins; a field with no origin is
 *   absent.
 */
export function capabilitySourcesOf(carrier: {
  sources?: Partial<Record<string, CapabilitySource>>;
  extraSources?: Record<string, CapabilitySource>;
}): CapabilitySources {
  const out: CapabilitySources = {};
  for (const field of SOURCED_CAPABILITY_FIELDS) {
    const value = carrier.sources?.[field] ?? carrier.extraSources?.[field];
    if (value !== undefined) out[field] = value;
  }
  return out;
}

/**
 * The origins split for the wire: v1 keys in `sources`, other known keys in `extraSources`, unknown keys dropped.
 *
 * Keys of {@link SOURCED_CAPABILITY_FIELDS_V1} go to `sources`, the other keys
 * of {@link SOURCED_CAPABILITY_FIELDS} to `extraSources`; unknown keys and
 * `undefined` values are dropped.
 *
 * @param all - The origins of any fields, for example a {@link CapabilitySources}.
 * @returns `sources`, always present (possibly empty), and `extraSources`,
 *   present only when it has at least one key.
 */
export function wireCapabilitySources(all: Partial<Record<string, CapabilitySource>>): {
  sources: z.infer<typeof capabilitySourcesSchema>;
  extraSources?: Record<string, CapabilitySource>;
} {
  const sources: z.infer<typeof capabilitySourcesSchema> = {};
  const extraSources: Record<string, CapabilitySource> = {};
  for (const [field, value] of Object.entries(all)) {
    if (value === undefined) continue;
    if ((SOURCED_CAPABILITY_FIELDS_V1 as readonly string[]).includes(field))
      sources[field as (typeof SOURCED_CAPABILITY_FIELDS_V1)[number]] = value;
    else if ((SOURCED_CAPABILITY_FIELDS as readonly string[]).includes(field))
      extraSources[field] = value;
  }
  return { sources, ...(Object.keys(extraSources).length > 0 && { extraSources }) };
}

/**
 * The host's view of a model, passed in the `capabilities` of `ai.chat`
 * params: the capabilities from the stored model list, with probe findings
 * and manual corrections applied, and their origins.
 */
export const coreCapabilitiesSchema = z.object({
  /** The capabilities ({@link modelCapabilitiesSchema}). */
  values: modelCapabilitiesSchema,
  /** The origin of the v1 fields ({@link capabilitySourcesSchema}); may be `{}`. */
  sources: capabilitySourcesSchema,
  /**
   * Protocol 1.1: the origin of the fields tracked since 1.1
   * ({@link extraCapabilitySourcesSchema}).
   */
  extraSources: extraCapabilitySourcesSchema.optional(),
});
/** Inferred type of {@link coreCapabilitiesSchema}. */
export type CoreCapabilities = z.infer<typeof coreCapabilitiesSchema>;

/**
 * The params of `ai.chat`: run one model turn on a conversation.
 *
 * Their `capabilities` are the host's view of the called model's capabilities:
 * those from the stored model list, with probe findings and manual corrections
 * applied. The connector uses it to adapt its request; optional (a connector
 * that does not receive it keeps its own view).
 */
export const chatParamsSchema = z.object({
  /** The connection to use, 1 to 256 characters (`PROTOCOL_LIMITS.idChars`). */
  connectionId: id,
  /**
   * The model to call, 1 to 256 characters (`PROTOCOL_LIMITS.idChars`).
   * Whether it is exactly the `id` listed by `ai.listModels` is not specified.
   */
  model: id,
  /** The conversation and its settings ({@link chatRequestSchema}). */
  request: chatRequestSchema,
  /**
   * The host's view of the called model's capabilities
   * ({@link coreCapabilitiesSchema}): those from the stored model list, with
   * probe findings and manual corrections applied. The connector uses it to
   * adapt its request; optional (a connector that does not receive it keeps
   * its own view).
   */
  capabilities: coreCapabilitiesSchema.optional(),
});
/** Inferred type of {@link chatParamsSchema}. */
export type ChatParams = z.infer<typeof chatParamsSchema>;

/**
 * Protocol 1.2: the identifier of a reasoning effort level, 1 to 48 characters.
 * It is the provider's own identifier, opaque and compared exactly, case
 * included: neither peer orders, maps or replaces it.
 */
export const effortIdentifierSchema = z
  .string()
  .min(1)
  .max(48)
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/);

/**
 * Protocol 1.2: the params of `ai.chatWithEffort`. Those of `ai.chat`, with a
 * required `reasoningEffort` that takes any advertised identifier.
 */
export const chatWithEffortParamsSchema = chatParamsSchema.extend({
  request: chatRequestSchema.extend({ reasoningEffort: effortIdentifierSchema }),
});
/** Inferred type of {@link chatWithEffortParamsSchema}. */
export type ChatWithEffortParams = z.infer<typeof chatWithEffortParamsSchema>;

/**
 * Protocol 1.2: the result of `ai.chatWithEffort`. That of `ai.chat`, with the
 * level the provider reported having applied.
 */
export const chatWithEffortResultSchema = chatResultSchema.extend({
  /**
   * The level the provider reported having applied, unchanged. Absent: the
   * provider reported none, and the level is not confirmed. A connector never
   * fills it in from the request, and fails when it differs from the request.
   */
  reportedReasoningEffort: effortIdentifierSchema.optional(),
});
/** Inferred type of {@link chatWithEffortResultSchema}. */
export type ChatWithEffortResult = z.infer<typeof chatWithEffortResultSchema>;

const evidenceSource = z.enum(CAPABILITY_SOURCES).exclude(['default']);
const flagFact = z.object({ value: z.boolean(), source: evidenceSource });
const limitFact = z.object({ value: z.number().int().positive(), source: evidenceSource });

/**
 * Protocol 1.2: what the connector knows about a model, fact by fact. A missing
 * member means unknown. It is never filled from `capabilities`, and an estimate
 * is not a fact: the origin `default` is refused. When the evidence denies a
 * feature, `capabilities` must deny it too.
 */
export const modelEvidenceSchema = z.object({
  /** Facts about this exact model on this endpoint, each with its origin. Limits count tokens. */
  native: z.object({
    contextWindow: limitFact.optional(),
    maxOutput: limitFact.optional(),
    vision: flagFact.optional(),
    tools: flagFact.optional(),
    forcedToolChoice: flagFact.optional(),
    reasoning: flagFact.optional(),
    reasoningEffort: flagFact.optional(),
    temperature: flagFact.optional(),
    promptCache: flagFact.optional(),
    streaming: flagFact.optional(),
  }),
  /** What the connector can carry on this connection: a ceiling, or whether it forwards the feature. */
  adapter: z.object({
    contextWindow: z.number().int().positive().optional(),
    maxOutput: z.number().int().positive().optional(),
    vision: z.boolean().optional(),
    tools: z.boolean().optional(),
    forcedToolChoice: z.boolean().optional(),
    reasoning: z.boolean().optional(),
    reasoningEffort: z.boolean().optional(),
    temperature: z.boolean().optional(),
    promptCache: z.boolean().optional(),
    streaming: z.boolean().optional(),
  }),
});
/** Inferred type of {@link modelEvidenceSchema}. */
export type ModelEvidence = z.infer<typeof modelEvidenceSchema>;
/** The members of {@link ModelEvidence} that say whether a feature exists. */
export type EvidenceFeature = Exclude<keyof ModelEvidence['native'], 'contextWindow' | 'maxOutput'>;

/** A model of an `ai.listModels` result. */
export const modelEntrySchema = z.object({
  /**
   * The model identifier at the provider, without a prefix (the host adds the prefix).
   * 1 to 256 characters (`PROTOCOL_LIMITS.idChars`).
   */
  id,
  /** The name shown to the user, 1 to 256 characters. */
  displayName: z.string().min(1).max(256),
  /** What the model supports ({@link modelCapabilitiesSchema}). */
  capabilities: modelCapabilitiesSchema,
  /** The origin of the entry: one of {@link CAPABILITY_ORIGINS}. */
  origin: z.enum(CAPABILITY_ORIGINS),
  /** The origin field by field, when the connector knows it (defaults included). */
  sources: capabilitySourcesSchema.optional(),
  /** Protocol 1.1: the origin of the capabilities tracked after v1 (`capabilitySourcesOf` merges them). */
  extraSources: extraCapabilitySourcesSchema.optional(),
  /**
   * Protocol 1.2: the levels the connector forwards for this model and this
   * connection, at most 32, distinct. Absent: unknown. Empty: none.
   */
  reasoningEffortLevels: z
    .array(effortIdentifierSchema)
    .max(32)
    .refine((levels) => new Set(levels).size === levels.length, 'duplicate level')
    .optional(),
  /** Protocol 1.2: {@link modelEvidenceSchema}. Absent: read `capabilities` as in 1.1. */
  evidence: modelEvidenceSchema.optional(),
});
/** Inferred type of {@link modelEntrySchema}. */
export type ModelEntry = z.infer<typeof modelEntrySchema>;

/**
 * The params of `ai.listModels`: list the models a connection offers.
 * `connectionId` is the connection to list, 1 to 256 characters
 * (`PROTOCOL_LIMITS.idChars`).
 */
export const listModelsParamsSchema = z.object({ connectionId: id });
/**
 * The result of `ai.listModels`. A failure is answered with a
 * `PROVIDER_ERROR`; {@link connectionStateOfFailure} reads it.
 */
export const listModelsResultSchema = z.object({
  /** The models ({@link modelEntrySchema}), at most 2,000 (`PROTOCOL_LIMITS.models`). */
  models: z.array(modelEntrySchema).max(PROTOCOL_LIMITS.models),
});
/** Inferred type of {@link listModelsResultSchema}. */
export type ListModelsResult = z.infer<typeof listModelsResultSchema>;

/**
 * The states of a connection: `ok` (it works), `auth` (the credentials were
 * rejected), `unreachable` (the provider could not be reached, or did not
 * answer in time), `incompatible` (any other failure).
 */
export const CONNECTION_STATES = ['ok', 'auth', 'unreachable', 'incompatible'] as const;
/** A member of {@link CONNECTION_STATES}. */
export type ConnectionState = (typeof CONNECTION_STATES)[number];

/**
 * A connection as ENTERED, not yet saved (a "Test" action before saving): its
 * non-secret fields and its secrets, supplied for this single call only.
 * `connectionId` is then the id of the connection being edited, or an
 * identifier generated for the test.
 *
 * The number of entries in `settings` and `secrets` is not bounded.
 */
export const connectionDraftSchema = z.object({
  /** The connection name, 1 to 200 characters. */
  name: z.string().min(1).max(200),
  /**
   * The non-secret field values: keys at most 64 characters; values a string
   * of at most 4,096 characters, a number or a boolean.
   */
  settings: z.record(z.string().max(64), z.union([z.string().max(4_096), z.number(), z.boolean()])),
  /**
   * The secret field values: keys at most 64 characters; values a string of at
   * most 65,536 characters (`PROTOCOL_LIMITS.secretChars`) or `null`. What
   * `null` means is not specified.
   */
  secrets: z.record(z.string().max(64), z.string().max(PROTOCOL_LIMITS.secretChars).nullable()),
});
/** Inferred type of {@link connectionDraftSchema}. */
export type ConnectionDraft = z.infer<typeof connectionDraftSchema>;

/** The params of `ai.testConnection`: check that a connection works, saved or as entered. */
export const testConnectionParamsSchema = z.object({
  /**
   * The connection to test, 1 to 256 characters (`PROTOCOL_LIMITS.idChars`).
   * With `draft`: the id of the connection being edited, or an identifier
   * generated for the test.
   */
  connectionId: id,
  /** The connection as entered ({@link connectionDraftSchema}), for this single call only. */
  draft: connectionDraftSchema.optional(),
});
/** The result of `ai.testConnection`. */
export const testConnectionResultSchema = z.object({
  /** The state of the connection: one of {@link CONNECTION_STATES}. */
  state: z.enum(CONNECTION_STATES),
  /** A short explanation, at most 512 characters. */
  detail: z.string().max(512).optional(),
  /**
   * Number of models reported by a successful test. An integer from 0 to
   * 2,000 (`PROTOCOL_LIMITS.models`).
   */
  modelCount: z.number().int().nonnegative().max(PROTOCOL_LIMITS.models).optional(),
});
/** Inferred type of {@link testConnectionResultSchema}. */
export type TestConnectionResult = z.infer<typeof testConnectionResultSchema>;

/**
 * The verdicts of a probe check: `yes`, `no`, or `unknown` when nothing is
 * proven.
 */
export const PROBE_VERDICTS = ['yes', 'no', 'unknown'] as const;
/**
 * What a real probe observed: `yes`, `no`, or `unknown` when nothing is
 * proven; whether usage was returned, whether reasoning was seen, and the
 * duration of each check.
 */
export const probeObservedSchema = z.object({
  /** Verdict on tool calls ({@link PROBE_VERDICTS}). */
  tools: z.enum(PROBE_VERDICTS),
  /** Verdict on a forced tool choice ({@link PROBE_VERDICTS}). */
  forcedToolChoice: z.enum(PROBE_VERDICTS),
  /** Verdict on image input ({@link PROBE_VERDICTS}). */
  vision: z.enum(PROBE_VERDICTS),
  /** Whether the provider returned usage. */
  usage: z.boolean(),
  /** Whether reasoning was seen. */
  reasoning: z.boolean(),
  /**
   * The duration of each check, in milliseconds (integers ≥ 0): keys `tools`,
   * `forcedToolChoice` and `vision`, each optional; any other key is rejected.
   */
  durationsMs: z.partialRecord(
    z.enum(['tools', 'forcedToolChoice', 'vision']),
    z.number().int().nonnegative(),
  ),
});
/** Inferred type of {@link probeObservedSchema}. */
export type ProbeObserved = z.infer<typeof probeObservedSchema>;

/**
 * The params of `ai.probeModel`: run real checks on one model and report what
 * they observed. `connectionId` is the connection and `model` the model to
 * probe, each 1 to 256 characters (`PROTOCOL_LIMITS.idChars`). Which calls a
 * probe makes, and whether they cost money, are not specified.
 */
export const probeModelParamsSchema = z.object({ connectionId: id, model: id });
/**
 * The result of `ai.probeModel`. A failed probe is answered with a
 * `PROVIDER_ERROR`; {@link connectionStateOfFailure} reads it.
 */
export const probeModelResultSchema = z.object({
  /** The model's capabilities after the probe ({@link modelCapabilitiesSchema}). */
  capabilities: modelCapabilitiesSchema,
  /** A short explanation, at most 512 characters. */
  detail: z.string().max(512).optional(),
  /** What the checks observed ({@link probeObservedSchema}). */
  observed: probeObservedSchema.optional(),
});
/** Inferred type of {@link probeModelResultSchema}. */
export type ProbeModelResult = z.infer<typeof probeModelResultSchema>;

/**
 * A failure of `ai.listModels` or `ai.probeModel` that tells the connection
 * state: a `PROVIDER_ERROR` of class `AUTH_ERROR` (credentials rejected),
 * `NETWORK_ERROR` or `TIMEOUT` (unreachable), anything else (incompatible);
 * `providerCode` carries the short detail.
 *
 * Transient classes such as `RATE_LIMIT` or `SERVER_ERROR` also give
 * `incompatible`. Whether a host must use this mapping is not specified.
 *
 * @param kind - The `kind` of the `ProviderErrorData` of the failure.
 * @returns `auth` for `AUTH_ERROR`, `unreachable` for `NETWORK_ERROR` and
 *   `TIMEOUT`, `incompatible` for any other class; never `ok`.
 */
export function connectionStateOfFailure(kind: ProviderErrorKind): Exclude<ConnectionState, 'ok'> {
  if (kind === 'AUTH_ERROR') return 'auth';
  if (kind === 'NETWORK_ERROR' || kind === 'TIMEOUT') return 'unreachable';
  return 'incompatible';
}

// ── Schema table by method (read by the host and the connector) ───────────────

/**
 * The schemas of every request, by method: `params` and `result`.
 *
 * {@link IMAGE_REQUEST_SCHEMAS} and {@link MOCKUP_REQUEST_SCHEMAS} are merged
 * into it. `$/ping` and `shutdown` take no params: their params schema accepts
 * only `undefined`, so a request with a `params` member (even `null` or `{}`)
 * fails with `INVALID_PARAMS`. A result schema of `z.null()` means that the
 * result must be `null`. The reference peer checks every outgoing request,
 * every handler result and every incoming message against this table.
 */
export const REQUEST_SCHEMAS = {
  initialize: { params: initializeParamsSchema, result: initializeResultSchema },
  '$/ping': { params: z.undefined(), result: pingResultSchema },
  shutdown: { params: z.undefined(), result: z.null() },
  'ai.listModels': { params: listModelsParamsSchema, result: listModelsResultSchema },
  'ai.testConnection': { params: testConnectionParamsSchema, result: testConnectionResultSchema },
  'ai.probeModel': { params: probeModelParamsSchema, result: probeModelResultSchema },
  'ai.chat': { params: chatParamsSchema, result: chatResultSchema },
  'ai.chatWithEffort': { params: chatWithEffortParamsSchema, result: chatWithEffortResultSchema },
  ...IMAGE_REQUEST_SCHEMAS,
  ...MOCKUP_REQUEST_SCHEMAS,
  'host.secrets.get': { params: secretsGetParamsSchema, result: secretsGetResultSchema },
  'host.secrets.set': { params: secretsSetParamsSchema, result: z.null() },
  'host.oauth.authorize': { params: oauthAuthorizeParamsSchema, result: z.null() },
} as const;

/**
 * The params schema of every notification, by method. The reference peer
 * checks every incoming notification against this table, but not the
 * notifications it sends.
 */
export const NOTIFICATION_SCHEMAS = {
  'connections.changed': connectionsChangedParamsSchema,
  '$/cancelRequest': cancelRequestParamsSchema,
  'ai.delta': deltaParamsSchema,
  '$/progress': progressParamsSchema,
  'host.log': hostLogParamsSchema,
  'host.netlog': hostNetlogParamsSchema,
} as const;

/** A request method: a key of {@link REQUEST_SCHEMAS}, in either direction. */
export type RequestMethod = keyof typeof REQUEST_SCHEMAS;
/** A notification method: a key of {@link NOTIFICATION_SCHEMAS}, in either direction. */
export type NotificationMethod = keyof typeof NOTIFICATION_SCHEMAS;
/** The params of request method `M`, inferred from its schema in {@link REQUEST_SCHEMAS}. */
export type ParamsOf<M extends RequestMethod> = z.infer<(typeof REQUEST_SCHEMAS)[M]['params']>;
/** The result of request method `M`, inferred from its schema in {@link REQUEST_SCHEMAS}. */
export type ResultOf<M extends RequestMethod> = z.infer<(typeof REQUEST_SCHEMAS)[M]['result']>;
/**
 * The params of notification method `M`, inferred from its schema in
 * {@link NOTIFICATION_SCHEMAS}.
 */
export type NotificationParamsOf<M extends NotificationMethod> = z.infer<
  (typeof NOTIFICATION_SCHEMAS)[M]
>;

/**
 * The localized names of a manifest or of a field.
 *
 * A record from a language key of 2 to 8 characters to a text of at most 512
 * characters.
 */
export const localizedTextSchema = localized;
