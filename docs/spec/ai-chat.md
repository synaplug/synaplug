# The `ai.chat` family: conversations

The `ai.chat` family (version 1) lets a host send a conversation to a model served by a connector
and get the model's answer back. This page defines the `ai.chat` request, its variant with an
explicit reasoning effort (`ai.chatWithEffort`), the messages and content blocks it carries, the tools a model may call, the `ai.delta` notifications that stream an answer,
the result with its usage and cost, and the `PROVIDER_ERROR` failures. Model listing, connection
tests and model probes, which belong to the same family, are defined in [Models](models.md).

Source: [`protocol.ts`](../../packages/protocol/src/protocol.ts),
[`jsonRpc.ts`](../../packages/protocol/src/jsonRpc.ts),
[`rpcPeer.ts`](../../packages/protocol/src/rpcPeer.ts),
[`pricing.ts`](../../packages/protocol/src/pricing.ts)

## Conventions

The code names the two peers after their role: `core` is the host and `plugin` is the connector
(`CORE_REQUESTS` are the requests the host sends to the connector, `PLUGIN_NOTIFICATIONS` the
notifications the connector sends to the host). The prose below says "host" and "connector".

| Message                   | Kind         | Direction        | Listed in              |
| ------------------------- | ------------ | ---------------- | ---------------------- |
| `ai.chat`                 | request      | host → connector | `CORE_REQUESTS`        |
| `ai.chatWithEffort` (1.2) | request      | host → connector | `CORE_REQUESTS`        |
| `ai.delta`                | notification | connector → host | `PLUGIN_NOTIFICATIONS` |

- Every message MUST validate against the schemas of `REQUEST_SCHEMAS` (params and result) and
  `NOTIFICATION_SCHEMAS`. The reference peer, `RpcPeer`, validates every message it receives and
  every request and result it sends (not the notifications it sends, such as `ai.delta`: the
  receiver checks them), and treats an invalid message as a fault of the other peer.
- Object members that a schema does not list are accepted and dropped: the reference schemas are
  non-strict `zod` objects, and the generated JSON Schemas do not set `additionalProperties`. This
  is what lets a message of a later version pass through an older peer.
- String bounds count characters (Unicode code points, as zod counts them), not bytes; see
  [Units](limits.md#units).
- "integer" means a JSON number with no fractional part, within the safe integer range
  (±9,007,199,254,740,991).
- The JSON Schema of every message is in
  [`protocol-v1.2.schema.json`](../../packages/protocol/schemas/protocol-v1.2.schema.json), under
  `$defs`: `ai.chat.params`, `ai.chat.result`, the same for `ai.chatWithEffort`,
  `ai.delta.params` and `providerErrorData`. The `zod`
  schemas remain the reference.

The family also holds the image generation methods `ai.generateImage` and `ai.editImage`
(protocol 1.1, [`imageGeneration.ts`](../../packages/protocol/src/imageGeneration.ts)), which this
page does not cover.

## `ai.chat`

A request from the host to the connector: run one model turn on a conversation.

### Params (`chatParamsSchema`, type `ChatParams`)

| Field          | Type                                             | Required | Constraints    | Description                                                     |
| -------------- | ------------------------------------------------ | -------- | -------------- | --------------------------------------------------------------- |
| `connectionId` | string                                           | yes      | 1 to 256 chars | The connection to use.                                          |
| `model`        | string                                           | yes      | 1 to 256 chars | The model to call.                                              |
| `request`      | [`ChatRequest`](#the-request)                    | yes      |                | The conversation and its settings.                              |
| `capabilities` | [`CoreCapabilities`](models.md#corecapabilities) | no       |                | The host's view of the called model's capabilities (see below). |

`capabilities` is the host's view of the model: the capabilities from the stored model list, with
probe findings and manual corrections applied. The connector uses it to adapt its request. It is
optional: a connector that does not receive it keeps its own view of the model.

> **Unspecified.** The code does not say whether `model` carries the model identifier exactly as
> the connector listed it in `ai.listModels` (`ModelEntry.id`, which is "without a prefix, the host
> adds the prefix") or some other form. Nor does it say what a connector does when `capabilities`
> contradicts what it knows of the model.

### The request

`chatRequestSchema`, type `ChatRequest`. The request is typed field by field: there is no untyped
`parameters` bag.

| Field             | Type                                | Required | Constraints                           | Description                                |
| ----------------- | ----------------------------------- | -------- | ------------------------------------- | ------------------------------------------ |
| `agentType`       | string                              | no       | at most 64 chars                      | A label chosen by the host.                |
| `systemPrompt`    | string                              | yes      | at most 4,194,304 chars; may be empty | The system instructions.                   |
| `messages`        | array of [`ChatMessage`](#messages) | yes      | at most 2,000 items; may be empty     | The conversation.                          |
| `tools`           | array of [`Tool`](#tools)           | no       | at most 256 items                     | The tools the model may call.              |
| `toolChoice`      | [`ToolChoice`](#tool-choice)        | no       |                                       | How the model must use the tools.          |
| `reasoningEffort` | string                              | no       | `low`, `medium` or `high`             | The reasoning effort asked of the model.   |
| `promptCacheKey`  | string                              | no       | at most 256 chars                     | A key for the provider's prompt cache.     |
| `temperature`     | number                              | no       | 0 to 2                                | The sampling temperature.                  |
| `maxTokens`       | integer                             | no       | 1 to 1,000,000                        | The maximum length of the answer.          |
| `stream`          | boolean                             | yes      |                                       | `true`: stream the answer with `ai.delta`. |

No field has a default value in the schema.

The model capability `reasoningEffort` ([Models](models.md#capabilities)) tells whether the
connector forwards `reasoningEffort` to the provider; when that capability is absent, the connector
forwards it if the model has `reasoning`. To ask for a level outside these three, see
[`ai.chatWithEffort`](#aichatwitheffort).

> **Unspecified.** The code gives no meaning to `agentType` beyond its type, and does not define
> how a connector uses `promptCacheKey`. It does not say what happens when `temperature`,
> `maxTokens` or `reasoningEffort` is absent (provider default or connector default). Beyond the
> forwarding rule above (the connector does not forward `reasoningEffort` when the model's
> `reasoningEffort` capability is `false`, or absent with `reasoning: false`), it does not say
> whether such a request is an error. The unit of `maxTokens` is not stated in
> the schema; the name and the `usage` counters suggest tokens. The order of `messages` is not
> stated either; the examples on this page list them oldest first.

### Messages

`chatMessageSchema`, type `ChatMessage`.

| Field     | Type                                       | Required | Constraints                       | Description            |
| --------- | ------------------------------------------ | -------- | --------------------------------- | ---------------------- |
| `role`    | string                                     | yes      | `user` or `assistant`             | Who wrote the message. |
| `content` | array of [`ContentBlock`](#content-blocks) | yes      | at most 4,096 items; may be empty | The message content.   |

There is no `system` role: system instructions travel in `request.systemPrompt`.

> **Unspecified.** The schema lets any block type appear in either role, and in the result. The
> code does not say which blocks a role may carry (for example whether a `tool_result` must sit in a
> `user` message), nor whether consecutive messages may share a role.

### Content blocks

`contentBlockSchema`, type `ContentBlock`: a union discriminated by `type`. Every block accepts an
optional `cache_control`.

#### `text`

| Field           | Type                             | Required | Constraints             |
| --------------- | -------------------------------- | -------- | ----------------------- |
| `type`          | `"text"`                         | yes      |                         |
| `text`          | string                           | yes      | at most 4,194,304 chars |
| `cache_control` | [`CacheControl`](#cache_control) | no       |                         |

#### `image`

| Field              | Type                             | Required | Constraints                                                   |
| ------------------ | -------------------------------- | -------- | ------------------------------------------------------------- |
| `type`             | `"image"`                        | yes      |                                                               |
| `source`           | object                           | yes      |                                                               |
| `source.type`      | `"base64"`                       | yes      |                                                               |
| `source.mediaType` | string                           | yes      | `image/png`, `image/jpeg`, `image/gif` or `image/webp`        |
| `source.data`      | string                           | yes      | at most 34,952,538 chars (`PROTOCOL_LIMITS.imageBase64Chars`) |
| `cache_control`    | [`CacheControl`](#cache_control) | no       |                                                               |

`source.data` holds the image in base64. Its bound is the base64 length of 25 MiB of image bytes,
plus 4 characters.

> **Unspecified.** The schema does not check that `data` is valid base64, nor that the decoded
> bytes match `mediaType`. Whether a connector may send an `image` block for a model whose
> `vision` capability is `false`, and what happens then, is not defined.

#### `tool_use`

A call to a tool, made by the model.

| Field           | Type                             | Required | Constraints                    | Description                  |
| --------------- | -------------------------------- | -------- | ------------------------------ | ---------------------------- |
| `type`          | `"tool_use"`                     | yes      |                                |                              |
| `id`            | string                           | yes      | 1 to 256 chars                 | The call identifier.         |
| `name`          | string                           | yes      | 1 to 256 chars                 | The name of the tool called. |
| `input`         | object                           | yes      | any JSON object (not an array) | The call arguments.          |
| `cache_control` | [`CacheControl`](#cache_control) | no       |                                |                              |

#### `tool_result`

The result of a tool call, given back to the model.

| Field           | Type                             | Required | Constraints             | Description                            |
| --------------- | -------------------------------- | -------- | ----------------------- | -------------------------------------- |
| `type`          | `"tool_result"`                  | yes      |                         |                                        |
| `tool_use_id`   | string                           | yes      | 1 to 256 chars          | The `id` of the `tool_use` it answers. |
| `content`       | string                           | yes      | at most 4,194,304 chars | The result, as text.                   |
| `is_error`      | boolean                          | no       |                         | `true`: the tool failed.               |
| `cache_control` | [`CacheControl`](#cache_control) | no       |                         |                                        |

> **Known limitation.** A tool result is a single string: it cannot carry images or structured
> blocks.

> **Unspecified.** The code does not require `tool_use` identifiers to be unique within a
> conversation, nor every `tool_use` to be answered by a `tool_result`. It does not state that an
> absent `is_error` means `false`.

#### `provider_state`

An opaque piece of provider state, kept in the conversation.

| Field           | Type                             | Required | Constraints                                                                |
| --------------- | -------------------------------- | -------- | -------------------------------------------------------------------------- |
| `type`          | `"provider_state"`               | yes      |                                                                            |
| `provider`      | string                           | yes      | 1 to 128 chars                                                             |
| `data`          | string                           | yes      | at most 262,144 chars (`PROTOCOL_LIMITS.providerStateBytes`); may be empty |
| `cache_control` | [`CacheControl`](#cache_control) | no       |                                                                            |

> **Unspecified.** The code does not define the format of `data` (free text, JSON, base64), the
> namespace of `provider`, who produces the block, nor whether a host must send it back unchanged
> in later requests, to the same connector only or to any connector.

> **Known limitation.** The bound of `data` is named `providerStateBytes`, but it counts
> characters (Unicode code points), not bytes. The comment on this bound reads "one `provider_state` per
> message", but the schema does not limit the number of `provider_state` blocks in a message.

#### `cache_control`

| Field  | Type          | Required | Constraints |
| ------ | ------------- | -------- | ----------- |
| `type` | `"ephemeral"` | yes      |             |

`ephemeral` is the only value. Any other member of the object is dropped.

> **Unspecified.** The code does not define what `cache_control` asks of the connector (for example
> a prompt cache breakpoint after the block), how it relates to the `promptCache` capability, nor
> what a connector does with it when the model has no prompt cache.

> **Known limitation.** The block fields mix two casings: `cache_control`, `tool_use_id` and
> `is_error` are in snake_case, while `mediaType`, `inputSchema`, `maxTokens` and every other field
> of the protocol are in camelCase. The names are frozen.

#### Example: one block of each type

```json
[
  { "type": "text", "text": "Describe this picture.", "cache_control": { "type": "ephemeral" } },
  {
    "type": "image",
    "source": {
      "type": "base64",
      "mediaType": "image/png",
      "data": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
    }
  },
  { "type": "tool_use", "id": "call_1", "name": "get_weather", "input": { "city": "Paris" } },
  { "type": "tool_result", "tool_use_id": "call_1", "content": "18 C, clear", "is_error": false },
  { "type": "provider_state", "provider": "acme.llm", "data": "opaque-state-1" }
]
```

### Tools

`toolSchema`.

| Field         | Type   | Required | Constraints                        | Description                           |
| ------------- | ------ | -------- | ---------------------------------- | ------------------------------------- |
| `name`        | string | yes      | 1 to 256 chars                     | The tool name, as used in `tool_use`. |
| `description` | string | yes      | at most 65,536 chars; may be empty | What the tool does.                   |
| `inputSchema` | object | yes      | any JSON object                    | The schema of the tool's `input`.     |

> **Unspecified.** The code does not say which JSON Schema dialect `inputSchema` follows, whether
> tool names must be unique, nor whether the connector or the host checks a `tool_use.input`
> against it.

### Tool choice

`toolChoiceSchema`: one of the strings `auto`, `required` or `none`, or an object that names one
function.

| Form                                  | Constraints            |
| ------------------------------------- | ---------------------- |
| `"auto"`, `"required"` or `"none"`    |                        |
| `{ "type": "function", "name": ... }` | `name`: 1 to 256 chars |

`required` and a named function are "forced" tool choices. The model capability
`forcedToolChoice` ([Models](models.md#capabilities)) says whether the model supports them; it is
`unknown` until tried.

> **Unspecified.** The code does not define the three strings beyond their names, what a connector
> does with a forced choice on a model whose `forcedToolChoice` is `no`, nor what happens when
> `toolChoice` is set without `tools`, or names a function that is not in `tools`.

### Result (`chatResultSchema`, type `ChatResult`)

| Field          | Type                                       | Required | Constraints                        | Description             |
| -------------- | ------------------------------------------ | -------- | ---------------------------------- | ----------------------- |
| `content`      | array of [`ContentBlock`](#content-blocks) | yes      | at most 4,096 items                | The model's answer.     |
| `finishReason` | string                                     | no       | `stop`, `tool_use` or `max_tokens` | Why the model stopped.  |
| `usage`        | [`Usage`](#usage)                          | no       |                                    | What the call consumed. |

The answer is a single assistant turn. When `finishReason` is `tool_use`, `content` holds the
`tool_use` blocks; the host runs the tools and sends a new `ai.chat` request whose messages end
with the `tool_result` blocks ([example](#example-a-tool-call)).

`usage` absent is not zero: a connector that does not know the usage does not make it up.

> **Unspecified.** The meaning of an absent `finishReason` is not defined.

> **Known limitation.** `finishReason` is a closed list. A provider stop reason outside the three
> values (for example a refusal or a content filter) has no value of its own, and the
> compatibility rule of the protocol forbids adding one to the list within version 1: an older peer
> would reject it.

### Usage

`usageSchema`.

| Field                      | Type    | Required | Constraints    | Description                                        |
| -------------------------- | ------- | -------- | -------------- | -------------------------------------------------- |
| `inputTokens`              | integer | yes      | ≥ 0            | Input tokens.                                      |
| `outputTokens`             | integer | yes      | ≥ 0            | Output tokens.                                     |
| `cacheCreationInputTokens` | integer | no       | ≥ 0            | Input tokens written to the prompt cache.          |
| `cacheReadInputTokens`     | integer | no       | ≥ 0            | Input tokens read from the prompt cache.           |
| `reasoningTokens`          | integer | no       | ≥ 0            | Reasoning tokens.                                  |
| `inputExcludesCache`       | `true`  | no       | only `true`    | `inputTokens` does not include the cache tokens.   |
| `priceUsd`                 | number  | no       | 0 to 1,000,000 | Protocol 1.1: the price of the call in US dollars. |

`inputTokens` includes the cache tokens (`cacheReadInputTokens` and `cacheCreationInputTokens`)
unless `inputExcludesCache` is `true`, in which case it counts only the input tokens outside the
cache. `inputExcludesCache: false` is invalid: a connector omits the field instead. This is how the
reference cost estimate, `estimateChatCost`, reads the counters
([Models](models.md#estimating-the-cost-of-a-call)).

### Reported cost

`usage.priceUsd` (protocol 1.1) is the price of the call as the connector measured it. Absent is
not zero: the host never makes the price up. When it is present, it takes precedence over any
estimate computed from the model's declared price (`ModelCapabilities.pricing`); when it is absent,
a host may estimate the cost from the token counters and the declared price, as
`estimateChatCost` does.

> **Unspecified.** The code does not say whether `reasoningTokens` are part of `outputTokens` or
> counted on top of them. The reference estimate bills `outputTokens` only and ignores
> `reasoningTokens`. Nor does it say whether `priceUsd` must include the cache costs, or how a
> connector reports a price it only learns after the response.

## `ai.chatWithEffort`

Protocol 1.2. A request from the host to the connector: run the same turn as `ai.chat`, with exactly
the reasoning effort the host asks for. A model may offer levels that `low`, `medium` and `high` do
not name. `ai.chat` cannot carry them: its list is closed, and an older connector would drop a new
member and run with its default. See [proposal 0001](../proposals/0001-reasoning-effort.md).

### Params (`chatWithEffortParamsSchema`, type `ChatWithEffortParams`)

Those of `ai.chat`, except that `request.reasoningEffort` is required and takes any effort identifier
(`effortIdentifierSchema`): a string of 1 to 48 characters matching `^[A-Za-z0-9][A-Za-z0-9_-]*$`.

An identifier is the provider's own, unchanged. It is opaque and compared exactly, case included:
`high` and `High` are two identifiers. Neither peer orders, maps or replaces it.

The `ai.delta` and `$/progress` notifications and the cancellation are those of `ai.chat`, which is
unchanged.

### Result (`chatWithEffortResultSchema`, type `ChatWithEffortResult`)

The result of `ai.chat`, with one optional member ([proposal](https://github.com/synaplug/synaplug/pull/22)):

| Field                     | Type              | Required | Description                                                                                    |
| ------------------------- | ----------------- | -------- | ---------------------------------------------------------------------------------------------- |
| `reportedReasoningEffort` | effort identifier | no       | The level the provider reported having applied, unchanged. Absent: the provider reported none. |

### When the host may send it

1. The connector answered `initialize` with `extendedReasoningEffort: true`
   ([Lifecycle](lifecycle.md#result)). It MUST do so only when it implements the method.
2. The host listed the models of the connection in the current session. A list kept from an earlier
   session does not count.
3. The latest list gives the level for this model, in
   [`reasoningEffortLevels`](models.md#effort-levels), and the evidence of the model does not deny
   adjustable effort. `effortLevelsOf` gives the levels that remain.

A `connections.changed` notification makes every earlier list stale, for both peers and whichever
connections it carries: the host MUST list again before it sends a level.

The connector checks the level against its own current list, and obtains that list if it has none.
It answers `INVALID_PARAMS` before any inference to a level that is absent, malformed or not listed.

When the host asks for no level, it uses `ai.chat` without `reasoningEffort`. When a list contains
`low`, `medium` or `high`, either method can carry that level and the host chooses. Only
`ai.chatWithEffort` gives the guarantees of this section.

### The level the provider applied

The connector MUST forward the exact identifier or fail. When the provider reports the level it
applied and it is another one, the call fails, even after fragments were sent: the connector never
returns such an answer as a success. The provider has run by then, so the call may be billed.

When the provider reports the level it applied and it is the requested one, the connector gives it in
`reportedReasoningEffort`. It never fills it in from the request. When the provider reports no level,
the call succeeds without the member.

The host presents the level as confirmed only when `reportedReasoningEffort` equals the requested
level. When the member is absent, it MUST NOT present the level as confirmed. When the member differs
from the request, the connector broke the rule above: the host treats the result as a failure and does
not retry. `@synaplug/host` then refuses the call with the reason `effort_mismatch`.

### Failures

| Situation                                    | Error                                                                                           |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| The level is absent, malformed or not listed | `INVALID_PARAMS`, before any inference                                                          |
| The connector does not implement the method  | `METHOD_NOT_FOUND`, before any inference                                                        |
| The provider refuses the level               | `PROVIDER_ERROR`, as for `ai.chat`                                                              |
| The provider reports another level           | `PROVIDER_ERROR` with `kind: "INVALID_REQUEST"` and `providerCode: "reasoning_effort_mismatch"` |

The host surfaces the failure. It MUST NOT retry with `ai.chat` or with another level.

### Example

```json
{
  "jsonrpc": "2.0",
  "id": 11,
  "method": "ai.chatWithEffort",
  "params": {
    "connectionId": "conn-1",
    "model": "acme-chat-large",
    "request": {
      "systemPrompt": "You are concise.",
      "messages": [{ "role": "user", "content": [{ "type": "text", "text": "Plan the week." }] }],
      "reasoningEffort": "xhigh",
      "stream": true
    }
  }
}
```

A provider that confirmed the level:

```json
{
  "jsonrpc": "2.0",
  "id": 11,
  "result": {
    "content": [{ "type": "text", "text": "Monday: review. Tuesday: tests." }],
    "finishReason": "stop",
    "reportedReasoningEffort": "xhigh"
  }
}
```

A provider that applied another level:

```json
{
  "jsonrpc": "2.0",
  "id": 11,
  "error": {
    "code": -32001,
    "message": "The provider applied another level",
    "data": { "kind": "INVALID_REQUEST", "providerCode": "reasoning_effort_mismatch" }
  }
}
```

## Streaming: `ai.delta`

A connector streams an answer with `ai.delta` notifications, sent while it serves the `ai.chat`
or `ai.chatWithEffort` request (the reference test does so for a request with `stream: true`).
Each one carries a fragment of the answer and is tied to the request by its `id`. The final answer
still comes as the result of the request.

### Params (`deltaParamsSchema`, type `DeltaParams`)

| Field  | Type              | Required | Constraints                              | Description                                                        |
| ------ | ----------------- | -------- | ---------------------------------------- | ------------------------------------------------------------------ |
| `id`   | integer or string | yes      | integer, or a string of at most 64 chars | The JSON-RPC `id` of the `ai.chat` or `ai.chatWithEffort` request. |
| `type` | string            | yes      | `delta` or `thinking`                    | The kind of fragment.                                              |
| `text` | string            | yes      | at most 1,048,576 chars; may be empty    | The fragment.                                                      |

The two kinds of fragment:

| `type`     | Fragment of                     |
| ---------- | ------------------------------- |
| `delta`    | the answer text.                |
| `thinking` | the model's reasoning, as text. |

The reference peer hands the request `id` to the serving handler (`context.id`) and to the caller
before the request is sent (the `onId` callback of `RpcPeer.request`), so that both sides can tie
`ai.delta` to it. An `ai.delta` whose params do not match the schema is a protocol error on the
host side (`invalid notification: ai.delta`).

In the reference test, the connector sends the deltas `hel` and `lo`, then returns a result whose
`content` holds the whole text `hello`.

> **Unspecified.** The code does not say:
>
> - whether the result `content` MUST repeat the text already streamed (the reference test does);
> - where `thinking` text goes in the result: no content block type holds reasoning text;
> - whether `ai.delta` is allowed when `stream` is `false`, or when the model's `streaming`
>   capability is `false`;
> - whether a delta may arrive after the response, and what a host does with a delta whose `id`
>   names no pending request (the reference peer passes every valid `ai.delta` to its handler
>   without checking the `id`);
> - whether an empty `text` is meaningful.

> **Known limitation.** The string form of `id` has no minimum length: `""` is a valid `ai.delta`
> id, while a JSON-RPC request id must be 1 to 64 characters (`rpcIdSchema`). An empty-string id
> can therefore never name a request.

## Errors

### `PROVIDER_ERROR`

When the provider refuses or fails, the connector answers the request with a JSON-RPC error of code
`PROVIDER_ERROR` (`RPC_ERRORS.PROVIDER_ERROR`, `-32001`), whose `data` carries a
`ProviderErrorData`. The `message` of a JSON-RPC error is at most 4,096 characters.

`providerErrorDataSchema`, type `ProviderErrorData`:

| Field          | Type    | Required | Constraints                                                        | Description                                    |
| -------------- | ------- | -------- | ------------------------------------------------------------------ | ---------------------------------------------- |
| `kind`         | string  | yes      | one of `PROVIDER_ERROR_KINDS` (below)                              | The failure class.                             |
| `status`       | integer | no       | 100 to 599                                                         | The provider's status code.                    |
| `headers`      | object  | no       | names at most 128 chars, values at most 1,024 chars, string values | Response headers.                              |
| `body`         | string  | no       | at most 16,384 chars                                               | The response body.                             |
| `retryAfterMs` | integer | no       | ≥ 0                                                                | How long to wait before retrying, in ms.       |
| `providerCode` | string  | no       | at most 128 chars                                                  | The provider's own error code, a short detail. |

`PROVIDER_ERROR_KINDS` (type `ProviderErrorKind`), in order: `RATE_LIMIT`, `QUOTA_EXHAUSTED`,
`CREDIT_EXHAUSTED`, `SERVER_ERROR`, `CONTEXT_OVERFLOW`, `STREAM_INTERRUPTED`, `AUTH_ERROR`,
`INVALID_REQUEST`, `NETWORK_ERROR`, `TIMEOUT`, `MODEL_NOT_FOUND`, `UNKNOWN`. The code describes
them as the common provider failure classes, plus exhausted credit.

For a failure of `ai.listModels` or `ai.probeModel`, `connectionStateOfFailure` turns the `kind`
into a connection state ([Models](models.md#connection-state-of-a-failure)).

For image generation, the code states that a moderation refusal has no class of its own: the
connector returns `kind: "INVALID_REQUEST"` with `providerCode: "content_policy_violation"`.

For `ai.chatWithEffort`, a provider that reports another level than the one requested is a failure:
`kind: "INVALID_REQUEST"` with `providerCode: "reasoning_effort_mismatch"`
([above](#the-level-the-provider-applied)).

```json
{
  "jsonrpc": "2.0",
  "id": 9,
  "error": {
    "code": -32001,
    "message": "rate limited",
    "data": {
      "kind": "RATE_LIMIT",
      "status": 429,
      "retryAfterMs": 2000,
      "providerCode": "rate_limit"
    }
  }
}
```

> **Unspecified.** The code defines each kind by its name only, and does not say how a host reacts
> to each one (retry, back-off, user message). It does not say whether `status` is an HTTP status,
> whether `retryAfterMs` binds the host, whether `headers` and `body` must be redacted of secrets
> before they are sent, nor what a host does when a `PROVIDER_ERROR` comes without `data` or with an
> invalid `data`.

> **Known limitation.** The reference peer does not validate `data` against
> `providerErrorDataSchema`: the JSON-RPC envelope types `data` as any value, and a malformed
> `data` reaches the caller as is. `headers` has no bound on the number of entries.

### Other failures of `ai.chat`

They apply to `ai.chatWithEffort` as well, with `chatWithEffortParamsSchema`. They come from the
JSON-RPC envelope and the reference peer ([`jsonRpc.ts`](../../packages/protocol/src/jsonRpc.ts),
[`rpcPeer.ts`](../../packages/protocol/src/rpcPeer.ts)):

| Situation                                                              | Reference behaviour                                                                                                                                           |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Params that fail `chatParamsSchema`                                    | The sender refuses to send them (`INVALID_PARAMS`, locally); a receiver answers `INVALID_PARAMS` (`-32602`).                                                  |
| The connector does not serve `ai.chat`                                 | `METHOD_NOT_FOUND` (`-32601`).                                                                                                                                |
| The connector's handler returns a result that fails `chatResultSchema` | The connector answers `INTERNAL_ERROR` (`-32603`) instead of sending it.                                                                                      |
| A result received that fails `chatResultSchema`                        | The host reports a protocol error and rejects the call with code `INVALID_REQUEST` (`-32600`).                                                                |
| The host cancels the call                                              | `REQUEST_CANCELLED` (`-32800`), as described below.                                                                                                           |
| The handler throws an error that is not an RPC error                   | `INTERNAL_ERROR`, with the error message (or the thrown value turned into a string) cut to its first 4,096 UTF-16 code units, hence at most 4,096 characters. |

To cancel a call, the host sends `$/cancelRequest` with the request `id` and rejects the call at
once with `REQUEST_CANCELLED`. On the connector side, the handler's `AbortSignal` fires; if the
handler then fails, the connector answers `REQUEST_CANCELLED`. A response that arrives after the
cancellation is ignored. See the [last example](#example-a-tool-call).

> **Known limitation.** When the connector relays an RPC error (for example a `PROVIDER_ERROR`),
> the reference peer copies its `message` without cutting it. A message longer than 4,096
> characters makes the response invalid for the host's envelope schema: the host reports a
> protocol error and the call stays pending until it is cancelled or the peer is closed.
> A received result outside the schema is reported with `INVALID_REQUEST`, a code JSON-RPC 2.0
> defines for an invalid request object.

> **Unspecified.** No deadline is defined for `ai.chat`: the reference peer leaves it to the
> caller's `AbortSignal`.

## Limits

The bounds that apply to an `ai.chat` exchange. Those with a name are in `PROTOCOL_LIMITS`.

| Bound                                                     | Value            | Name                                 |
| --------------------------------------------------------- | ---------------- | ------------------------------------ |
| `connectionId`, `model`                                   | 1 to 256 chars   | `PROTOCOL_LIMITS.idChars`            |
| `systemPrompt`, `text`, `tool_result.content`             | 4,194,304 chars  | `PROTOCOL_LIMITS.textChars`          |
| Messages per request                                      | 2,000            | `PROTOCOL_LIMITS.messages`           |
| Blocks per message and per result                         | 4,096            |                                      |
| Tools per request                                         | 256              | `PROTOCOL_LIMITS.tools`              |
| Tool description                                          | 65,536 chars     |                                      |
| Tool, `tool_use` and named-function names, `tool_use` ids | 1 to 256 chars   |                                      |
| Base64 image data                                         | 34,952,538 chars | `PROTOCOL_LIMITS.imageBase64Chars`   |
| `provider_state.data`                                     | 262,144 chars    | `PROTOCOL_LIMITS.providerStateBytes` |
| `provider_state.provider`                                 | 1 to 128 chars   |                                      |
| `agentType`                                               | 64 chars         |                                      |
| `promptCacheKey`                                          | 256 chars        |                                      |
| `reasoningEffort` of `ai.chatWithEffort`                  | 1 to 48 chars    |                                      |
| `temperature`                                             | 0 to 2           |                                      |
| `maxTokens`                                               | 1 to 1,000,000   |                                      |
| `ai.delta` text                                           | 1,048,576 chars  |                                      |
| `ai.delta` string id                                      | 64 chars         |                                      |
| `usage.priceUsd`                                          | 0 to 1,000,000   |                                      |
| JSON-RPC error `message`                                  | 4,096 chars      |                                      |
| `ProviderErrorData.body`                                  | 16,384 chars     |                                      |

> **Unspecified.** There is no bound on the total size of a request or a result: the per-field
> bounds multiply (2,000 messages of 4,096 blocks each). The framing of messages on the channel,
> and any size limit it sets, is outside these schemas.

## Examples

The examples of this section are complete JSON-RPC messages. The request ids are those the reference peer would
draw (integers counting up from 1); the connection and model names are made up.

### Example: an exchange without streaming

The host asks a question, with its view of the model's capabilities.

```json
{
  "jsonrpc": "2.0",
  "id": 7,
  "method": "ai.chat",
  "params": {
    "connectionId": "conn-1",
    "model": "acme-chat-large",
    "request": {
      "agentType": "assistant",
      "systemPrompt": "You are a concise assistant.",
      "messages": [
        {
          "role": "user",
          "content": [{ "type": "text", "text": "What is the capital of France?" }]
        }
      ],
      "temperature": 0.2,
      "maxTokens": 256,
      "stream": false
    },
    "capabilities": {
      "values": {
        "contextWindow": 128000,
        "maxOutput": 8192,
        "vision": true,
        "tools": "yes",
        "forcedToolChoice": "yes",
        "reasoning": false,
        "promptCache": true,
        "streaming": true,
        "pricing": { "inputPerMTokUsd": 3, "outputPerMTokUsd": 15, "cachedInputPerMTokUsd": 0.3 },
        "costPerCall": "metered"
      },
      "sources": { "tools": "detected", "forcedToolChoice": "detected" },
      "extraSources": { "pricing": "declared" }
    }
  }
}
```

The connector answers with the whole text, the usage and the measured price.

```json
{
  "jsonrpc": "2.0",
  "id": 7,
  "result": {
    "content": [{ "type": "text", "text": "Paris." }],
    "finishReason": "stop",
    "usage": { "inputTokens": 24, "outputTokens": 3, "priceUsd": 0.000117 }
  }
}
```

### Example: an exchange with streaming

The host asks for a streamed answer from a reasoning model.

```json
{
  "jsonrpc": "2.0",
  "id": 8,
  "method": "ai.chat",
  "params": {
    "connectionId": "conn-1",
    "model": "acme-reasoner",
    "request": {
      "systemPrompt": "You are a concise assistant.",
      "messages": [
        {
          "role": "user",
          "content": [
            {
              "type": "text",
              "text": "Which city is the capital of France?",
              "cache_control": { "type": "ephemeral" }
            }
          ]
        }
      ],
      "reasoningEffort": "medium",
      "promptCacheKey": "session-42",
      "stream": true
    }
  }
}
```

While it serves the request, the connector sends fragments tied to request `8`: reasoning first,
then the answer.

```json
{
  "jsonrpc": "2.0",
  "method": "ai.delta",
  "params": { "id": 8, "type": "thinking", "text": "The question asks for a capital city." }
}
```

```json
{ "jsonrpc": "2.0", "method": "ai.delta", "params": { "id": 8, "type": "delta", "text": "Paris" } }
```

```json
{
  "jsonrpc": "2.0",
  "method": "ai.delta",
  "params": { "id": 8, "type": "delta", "text": " is the capital of France." }
}
```

Then it returns the result. Here the connector knows the usage but not the price, so `priceUsd` is
absent: the cost is unknown, not zero.

```json
{
  "jsonrpc": "2.0",
  "id": 8,
  "result": {
    "content": [{ "type": "text", "text": "Paris is the capital of France." }],
    "finishReason": "stop",
    "usage": {
      "inputTokens": 1250,
      "outputTokens": 140,
      "cacheReadInputTokens": 1024,
      "reasoningTokens": 96
    }
  }
}
```

### Example: a tool call

The host offers a tool and lets the model decide.

```json
{
  "jsonrpc": "2.0",
  "id": 10,
  "method": "ai.chat",
  "params": {
    "connectionId": "conn-1",
    "model": "acme-chat-large",
    "request": {
      "systemPrompt": "Use the tools when they help.",
      "messages": [
        { "role": "user", "content": [{ "type": "text", "text": "What is the weather in Paris?" }] }
      ],
      "tools": [
        {
          "name": "get_weather",
          "description": "Current weather for a city.",
          "inputSchema": {
            "type": "object",
            "properties": { "city": { "type": "string" } },
            "required": ["city"]
          }
        }
      ],
      "toolChoice": "auto",
      "stream": false
    }
  }
}
```

The model calls the tool and stops with `tool_use`.

```json
{
  "jsonrpc": "2.0",
  "id": 10,
  "result": {
    "content": [
      { "type": "text", "text": "Let me check." },
      { "type": "tool_use", "id": "call_1", "name": "get_weather", "input": { "city": "Paris" } }
    ],
    "finishReason": "tool_use",
    "usage": { "inputTokens": 310, "outputTokens": 22 }
  }
}
```

The host runs the tool, then sends the conversation again with the model's turn and the tool
result. The schema does not say which role carries a `tool_result`; this example puts it in a
`user` message.

```json
{
  "jsonrpc": "2.0",
  "id": 11,
  "method": "ai.chat",
  "params": {
    "connectionId": "conn-1",
    "model": "acme-chat-large",
    "request": {
      "systemPrompt": "Use the tools when they help.",
      "messages": [
        {
          "role": "user",
          "content": [{ "type": "text", "text": "What is the weather in Paris?" }]
        },
        {
          "role": "assistant",
          "content": [
            { "type": "text", "text": "Let me check." },
            {
              "type": "tool_use",
              "id": "call_1",
              "name": "get_weather",
              "input": { "city": "Paris" }
            }
          ]
        },
        {
          "role": "user",
          "content": [
            {
              "type": "tool_result",
              "tool_use_id": "call_1",
              "content": "{\"tempC\":18,\"sky\":\"clear\"}"
            }
          ]
        }
      ],
      "tools": [
        {
          "name": "get_weather",
          "description": "Current weather for a city.",
          "inputSchema": {
            "type": "object",
            "properties": { "city": { "type": "string" } },
            "required": ["city"]
          }
        }
      ],
      "toolChoice": "auto",
      "stream": false
    }
  }
}
```

```json
{
  "jsonrpc": "2.0",
  "id": 11,
  "result": {
    "content": [{ "type": "text", "text": "It is 18 °C and clear in Paris." }],
    "finishReason": "stop",
    "usage": { "inputTokens": 352, "outputTokens": 12 }
  }
}
```

To cancel a call in progress, the host sends `$/cancelRequest` with the request id:

```json
{ "jsonrpc": "2.0", "method": "$/cancelRequest", "params": { "id": 11 } }
```
