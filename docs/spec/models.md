# Models: listing, connection tests and probes

A host learns what a connection offers through three requests of the `ai.chat` family:
`ai.listModels` lists the models and their capabilities, `ai.testConnection` checks a connection
(saved or not yet saved), and `ai.probeModel` observes what one model really supports. This page
defines those requests, the model entry and its capabilities, where each capability value comes
from (`sources` and `extraSources`), what the connector really knows about a model (`evidence`), the
effort levels it forwards, the price it declares for a model, the connection states, and the findings of a probe. The conversation itself is defined in
[The `ai.chat` family](ai-chat.md).

Source: [`protocol.ts`](../../packages/protocol/src/protocol.ts),
[`modelEvidence.ts`](../../packages/protocol/src/modelEvidence.ts),
[`pricing.ts`](../../packages/protocol/src/pricing.ts),
[`imageGeneration.ts`](../../packages/protocol/src/imageGeneration.ts)

## Conventions

The code names the two peers after their role: `core` is the host and `plugin` is the connector
(`CORE_REQUESTS` are the requests the host sends to the connector). The prose below says "host"
and "connector".

| Request             | Direction        | Listed in       | Params schema                | Result schema                |
| ------------------- | ---------------- | --------------- | ---------------------------- | ---------------------------- |
| `ai.listModels`     | host → connector | `CORE_REQUESTS` | `listModelsParamsSchema`     | `listModelsResultSchema`     |
| `ai.testConnection` | host → connector | `CORE_REQUESTS` | `testConnectionParamsSchema` | `testConnectionResultSchema` |
| `ai.probeModel`     | host → connector | `CORE_REQUESTS` | `probeModelParamsSchema`     | `probeModelResultSchema`     |

- Every message MUST validate against its schema in `REQUEST_SCHEMAS`. The reference peer,
  `RpcPeer`, validates the params and results of these requests on both sides, and treats an
  invalid message as a fault of the other peer.
- Object members that a schema does not list are accepted and dropped (non-strict `zod` objects;
  the generated JSON Schemas do not set `additionalProperties`). Records with a closed set of keys
  are the exception: `sources` and `observed.durationsMs` reject an unknown key.
- String bounds count characters (Unicode code points; see [Units](limits.md#units)). "integer" means a JSON number with no fractional part,
  within the safe integer range (±9,007,199,254,740,991).
- The JSON Schemas are in
  [`protocol-v1.2.schema.json`](../../packages/protocol/schemas/protocol-v1.2.schema.json), under
  `$defs`: `ai.listModels.params`, `ai.listModels.result`, and the same for `ai.testConnection`
  and `ai.probeModel`. The `zod` schemas remain the reference.
- Fields marked "1.1" or "1.2" were added by that version of the protocol. An older peer drops them.

## Capabilities

`modelCapabilitiesSchema`, type `ModelCapabilities`: what a model supports. It appears in a model
entry, in a probe result, and in the `capabilities` the host passes to `ai.chat`.

| Field              | Type                                             | Required | Constraints              | Description                                                                                                    |
| ------------------ | ------------------------------------------------ | -------- | ------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `contextWindow`    | integer                                          | yes      | ≥ 1                      | The size of the context window.                                                                                |
| `maxOutput`        | integer                                          | yes      | ≥ 1                      | The maximum length of an answer.                                                                               |
| `vision`           | boolean                                          | yes      |                          | The model accepts images.                                                                                      |
| `tools`            | string                                           | yes      | `yes`, `no` or `unknown` | The model can call tools.                                                                                      |
| `forcedToolChoice` | string                                           | yes      | `yes`, `no` or `unknown` | The model accepts a forced tool choice (`required` or a named function); `unknown` until tried.                |
| `reasoning`        | boolean                                          | yes      |                          | The model reasons.                                                                                             |
| `promptCache`      | boolean                                          | yes      |                          | The model has a prompt cache.                                                                                  |
| `streaming`        | boolean                                          | yes      |                          | The model can stream its answer.                                                                               |
| `reasoningEffort`  | boolean                                          | no       |                          | The connector forwards `request.reasoningEffort` to the provider. Absent: it does so if `reasoning` is `true`. |
| `text`             | boolean                                          | no       |                          | 1.1. The model answers with text (`ai.chat`). Absent: `true`.                                                  |
| `imageGeneration`  | [`ImageGenerationCapability`](#image-generation) | no       |                          | 1.1. The model generates images, with these settings.                                                          |
| `pricing`          | [`ModelPricing`](#declared-price)                | no       |                          | 1.1. The model's declared price.                                                                               |
| `costPerCall`      | string                                           | no       | `metered` or `none`      | 1.1. Whether a call costs money (`COST_PER_CALL`). Absent: unknown.                                            |

A model that only produces images declares `text: false`: the host then routes no agent to it,
that is, it does not use the model for conversations.

> **Unspecified.** The code does not state the unit of `contextWindow` and `maxOutput` (tokens, by
> their use alongside the `usage` counters), nor whether `contextWindow` includes `maxOutput`. It
> does not define how a host uses `tools: "unknown"`, nor whether `vision: false` forbids `image`
> blocks in a request.

### Image generation

`imageGenerationCapabilitySchema`, type `ImageGenerationCapability` (protocol 1.1). A model that
declares it can serve `ai.generateImage`, and `ai.editImage` when `supportsEdit` is `true`. The
host calls these methods only if the connector also declares the matching features in the
`ai.chat` family of its manifest (`AI_CHAT_IMAGE_FEATURES`: `image-generation`, `image-edit`).

A setting value is a string of 1 to 32 characters among the ASCII letters (either case: the
`zod` pattern is case-insensitive), the digits, `:`, `.`, `_` and `-`
(for example `1024x1024`, `auto`, `16:9`, `high`, `png`). These are bounded strings rather than
closed lists, so that a new value passes through an older peer.

| Field                     | Type                    | Required | Constraints       | Description                                          |
| ------------------------- | ----------------------- | -------- | ----------------- | ---------------------------------------------------- |
| `sizes`                   | array of setting values | yes      | 1 to 32 items     | The image sizes the model accepts.                   |
| `qualities`               | array of setting values | yes      | at most 32 items  | The qualities the model accepts.                     |
| `outputFormats`           | array of setting values | yes      | at most 32 items  | The output formats the model accepts.                |
| `supportsTransparency`    | boolean                 | yes      |                   | The model can produce a transparent background.      |
| `supportsEdit`            | boolean                 | yes      |                   | The model can edit a given image (`ai.editImage`).   |
| `supportsMultipleOutputs` | boolean                 | yes      |                   | The model can return several images in one call.     |
| `maxImagesPerCall`        | integer                 | yes      | 1 to 16           | Images per call.                                     |
| `approxLatencySeconds`    | number                  | yes      | 0 to 3,600        | The approximate duration of a call, in seconds.      |
| `maxReferenceImages`      | integer                 | no       | 0 to 16           | Reference images accepted per call. Absent: none.    |
| `priceUsd`                | array of image prices   | no       | at most 128 items | The price of one image. Absent: unknown, never zero. |

An image price (`imagePriceSchema`):

| Field     | Type          | Required | Constraints | Description                                                          |
| --------- | ------------- | -------- | ----------- | -------------------------------------------------------------------- |
| `size`    | setting value | yes      |             | The size this price applies to.                                      |
| `quality` | setting value | no       |             | The quality this price applies to. Absent: the model's only quality. |
| `usd`     | number        | yes      | 0 to 1,000  | The price of one image, in US dollars.                               |

> **Known limitation.** The `zod` pattern of a setting value is case-insensitive, so `AUTO` or
> `1024X1024` passes the reference schemas, while the generated JSON Schema pattern
> (`^[a-z0-9:x._-]{1,32}$`) carries no flag and rejects upper case. A validator built on the JSON
> Schema is stricter than the reference.

### Declared price

`modelPricingSchema`, type `ModelPricing` (protocol 1.1): the price of a text model, in US dollars
per million tokens, as declared by the connector.

| Field                   | Type   | Required | Constraints  | Description                                                                                               |
| ----------------------- | ------ | -------- | ------------ | --------------------------------------------------------------------------------------------------------- |
| `inputPerMTokUsd`       | number | yes      | 0 to 100,000 | The price of one million input tokens.                                                                    |
| `outputPerMTokUsd`      | number | yes      | 0 to 100,000 | The price of one million output tokens.                                                                   |
| `cachedInputPerMTokUsd` | number | no       | 0 to 100,000 | The price of one million input tokens read from the cache.                                                |
| `cacheWritePerMTokUsd`  | number | no       | 0 to 100,000 | The price of one million input tokens written to the cache (some providers bill cache writes separately). |

The declared price is an estimate before the call, for the host's budget, never a contract: the
price measured for a call (`usage.priceUsd`, see [Usage](ai-chat.md#usage)) takes precedence.

`COST_PER_CALL` lists the values of `costPerCall`:

| Value     | Meaning                                        |
| --------- | ---------------------------------------------- |
| `metered` | Every call is billed by usage.                 |
| `none`    | No per-call cost (for example, a local model). |
| (absent)  | Unknown: treated as paid, at an unknown price. |

### Estimating the cost of a call

`estimateChatCost(capabilities, tokens)` (in `pricing.ts`) is the reference reading of a declared
price. It takes the `pricing` and `costPerCall` of a model and a `TokenCounts` object, whose fields
follow the `usage` of an `ai.chat` result: `inputTokens`, `outputTokens`, and the optional
`cacheReadInputTokens`, `cacheCreationInputTokens`, `inputExcludesCache` (`true`) and `priceUsd`.
A host can call it before the call, with estimated tokens, or after it, with the tokens of
`usage`. It returns a `CostEstimate`, decided in this order:

1. `priceUsd` is given: `{ "kind": "measured", "usd": priceUsd }`.
2. `costPerCall` is `none`: `{ "kind": "free" }`.
3. No `pricing`: `{ "kind": "unknown" }`, whatever `costPerCall` says.
4. Otherwise `{ "kind": "estimated", "usd": ... }`, where, with negative counts read as 0:
   - cache reads are billed at `cachedInputPerMTokUsd`, or at `inputPerMTokUsd` when it is absent;
   - cache writes are billed at `cacheWritePerMTokUsd`, or at `inputPerMTokUsd` when it is absent;
   - the other input tokens are `inputTokens` when `inputExcludesCache` is `true`, otherwise
     `inputTokens` minus the cache reads and writes (never below 0), billed at `inputPerMTokUsd`;
   - output tokens are billed at `outputPerMTokUsd`.

For example, with `inputPerMTokUsd: 3`, `outputPerMTokUsd: 15` and `cachedInputPerMTokUsd: 0.3`,
the counters `{ inputTokens: 1200, outputTokens: 80, cacheReadInputTokens: 1000 }` give
200 × 3 + 1,000 × 0.3 + 80 × 15 = 2,100 dollars per million tokens, that is
`{ "kind": "estimated", "usd": 0.0021 }`. The same call reported as
`{ inputTokens: 200, outputTokens: 80, cacheReadInputTokens: 1000, inputExcludesCache: true }`
gives the same estimate.

> **Unspecified.** `reasoningTokens` play no part in the estimate. Whether they are billed apart
> from `outputTokens` is not stated.

## Origin of the capabilities

A capability value can be stated by the provider, observed by a probe, corrected by hand, or be a
fallback. The protocol tracks this at two levels: one origin for the whole model entry, and an
origin per field.

### Origin of a model entry

`CAPABILITY_ORIGINS`, the values of `ModelEntry.origin`: `declared`, `detected`, `manual`.

### Origin per field

`CAPABILITY_SOURCES` (type `CapabilitySource`), the values of an origin per field:

| Value      | The value was...        |
| ---------- | ----------------------- |
| `declared` | stated by the provider. |
| `detected` | observed by a probe.    |
| `manual`   | corrected by hand.      |
| `default`  | a fallback default.     |

A field with no origin counts as `declared`.

The fields whose origin is tracked are `SOURCED_CAPABILITY_FIELDS` (type `SourcedCapabilityField`).
They travel in two members:

| Member         | Schema                         | Keys                                                                                                                                                                                    | Values               |
| -------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `sources`      | `capabilitySourcesSchema`      | Only the v1 fields, `SOURCED_CAPABILITY_FIELDS_V1`: `contextWindow`, `maxOutput`, `vision`, `tools`, `forcedToolChoice`, `reasoning`. Every key is optional; any other key is rejected. | `CAPABILITY_SOURCES` |
| `extraSources` | `extraCapabilitySourcesSchema` | 1.1. Free keys matching `^[a-zA-Z][a-zA-Z0-9]{0,63}$`, at most 32 keys. The fields tracked since 1.1 are `imageGeneration`, `text`, `pricing` and `costPerCall`.                        | `CAPABILITY_SOURCES` |

The list of `sources` keys is frozen: an extra key would make an older peer reject the message (a
connector fault). That is why the capabilities tracked after v1 travel in `extraSources`, whose
keys are free, so that later additions get past an older peer. A receiver ignores an unknown key
of `extraSources`.

`promptCache`, `streaming` and `reasoningEffort` have no tracked origin. The
[evidence](#model-evidence) of a model gives one.

> **Known limitation.** The bound of 32 keys in `extraSources` is a `zod` refinement: the generated
> JSON Schema does not express it.

> **Unspecified.** The code does not say how `ModelEntry.origin` relates to the per-field origins
> (for example, what `origin: "detected"` means when `sources` says `declared` for every field), nor
> why the entry origin has no `default` value.

### `capabilitySourcesOf` and `wireCapabilitySources`

The in-memory view of all origins, v1 and later, is the type `CapabilitySources`: a partial record
from `SourcedCapabilityField` to `CapabilitySource`. It is a view for host and connector code,
never a wire shape. Two helpers convert it.

`capabilitySourcesOf(carrier)` merges what a message carries. For each field of
`SOURCED_CAPABILITY_FIELDS`, it takes `sources[field]`, or else `extraSources[field]`, and drops
every other key. `sources` wins when both name a field.

`wireCapabilitySources(all)` splits a view for the wire: v1 fields go to `sources`, the other
fields of `SOURCED_CAPABILITY_FIELDS` go to `extraSources`, unknown keys and `undefined` values are
dropped. `sources` is always present (possibly empty); `extraSources` is present only when it has
at least one key.

```ts
capabilitySourcesOf({
  sources: { tools: 'detected' },
  extraSources: { tools: 'manual', text: 'manual', contextWindow: 'default', later: 'declared' },
});
// → { contextWindow: 'default', tools: 'detected', text: 'manual' }

wireCapabilitySources({
  tools: 'detected',
  text: 'manual',
  pricing: 'declared',
  later: 'declared',
});
// → { sources: { tools: 'detected' }, extraSources: { text: 'manual', pricing: 'declared' } }
```

As the example shows, `capabilitySourcesOf` also reads a v1 field from `extraSources` when
`sources` does not name it, although `wireCapabilitySources` never writes one there.

> **Unspecified.** `capabilitySourcesOf` and `wireCapabilitySources` are helpers of the package.
> The code does not say whether their rules (`sources` wins over `extraSources`, a v1 field read
> from `extraSources`, unknown keys dropped) bind every implementation, or only describe what the
> reference code does.

### `CoreCapabilities`

`coreCapabilitiesSchema`, type `CoreCapabilities`: the host's view of a model, passed in
`ai.chat` params ([`ai.chat`](ai-chat.md#aichat)). The values come from the stored model list,
with probe findings and manual corrections applied.

| Field          | Type                                 | Required | Description                                      |
| -------------- | ------------------------------------ | -------- | ------------------------------------------------ |
| `values`       | [`ModelCapabilities`](#capabilities) | yes      | The capabilities.                                |
| `sources`      | per-field origins (v1 keys)          | yes      | The origin of the v1 fields; may be `{}`.        |
| `extraSources` | per-field origins (free keys)        | no       | 1.1. The origin of the fields tracked since 1.1. |

## Model evidence

Protocol 1.2. `modelEvidenceSchema`, type `ModelEvidence`. The capabilities of an entry need a value
for every field, even when nobody knows it. The optional `evidence` of an entry gives only what the
connector knows, in two layers. See [proposal 0002](../proposals/0002-model-evidence.md).

| Member    | Content                                                                                                                               |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `native`  | Facts about this exact model on this endpoint. Each one is `{ value, source }`, with `source` among `declared`, `detected`, `manual`. |
| `adapter` | What the connector can carry on this connection: a ceiling for a limit, or whether it forwards a feature.                             |

Both members are required when `evidence` is present. Both have the same optional members:

| Member                                                            | Type                                    | Description                               |
| ----------------------------------------------------------------- | --------------------------------------- | ----------------------------------------- |
| `contextWindow`, `maxOutput`                                      | integer from 1 to 9,007,199,254,740,991 | A limit, in tokens.                       |
| `reasoning`                                                       | boolean                                 | The model reasons.                        |
| `reasoningEffort`                                                 | boolean                                 | The reasoning effort can be adjusted.     |
| `temperature`                                                     | boolean                                 | The sampling temperature can be adjusted. |
| `vision`, `tools`, `forcedToolChoice`, `promptCache`, `streaming` | boolean                                 | As in the [capabilities](#capabilities).  |

A missing member means unknown, and `false` is an explicit refusal. An estimate is not a fact: the
source `default` is refused, and a connector that does not know leaves the member out.

Absent evidence and empty evidence differ. Without `evidence`, the host reads the capabilities as in
1.1. With `{ "native": {}, "adapter": {} }`, nothing is known, and the host MUST NOT fill a missing
fact from the capabilities. `text`, `imageGeneration`, `pricing` and `costPerCall` have no
counterpart in the evidence: they always keep their 1.1 reading.

```json
{
  "id": "acme-chat-large",
  "displayName": "Acme Chat Large",
  "origin": "declared",
  "capabilities": {
    "contextWindow": 8192,
    "maxOutput": 1024,
    "vision": false,
    "tools": "unknown",
    "forcedToolChoice": "unknown",
    "reasoning": true,
    "promptCache": false,
    "streaming": true
  },
  "sources": { "contextWindow": "default", "maxOutput": "default", "vision": "default" },
  "reasoningEffortLevels": ["low", "high", "xhigh"],
  "evidence": {
    "native": {
      "vision": { "value": true, "source": "declared" },
      "reasoning": { "value": true, "source": "declared" },
      "reasoningEffort": { "value": true, "source": "declared" }
    },
    "adapter": { "vision": false, "reasoning": true, "reasoningEffort": true, "streaming": true }
  }
}
```

The model accepts images, but this connector cannot carry them. Its limits are unknown: the numbers
of `capabilities` are estimates for an older host.

### Reading the evidence

`evidenceSupport(evidence, feature)` says whether a feature (`EvidenceFeature`) can be used:

| `native`  | `adapter` | Result    |
| --------- | --------- | --------- |
| `false`   | any       | `no`      |
| any       | `false`   | `no`      |
| `true`    | `true`    | `yes`     |
| otherwise |           | `unknown` |

`evidenceLimit(evidence, limit)` answers two questions about a limit. `ceiling` is the value to
apply: the smallest known value of the two layers. `model` is the limit of the model: the native value
only, absent when unknown. A host MUST NOT present a ceiling of the connector as a limit of the
model.

A host may restrict further by its own policy. It records when it received the evidence.

### Findings of the host

Evidence is what the connector knows. A host may hold its own findings about the same model and
connection: a probe, a test or a manual correction. A finding takes the place of the native fact, or
fills in a missing one. A success observed through this connector also affirms an adapter member
that is missing. A finding never overrides an adapter member that is `false`.

`evidenceWithFindings(evidence, findings, source)` applies this rule and leaves the evidence received
as it is. In the result of `ai.probeModel`, only [`observed`](#probe-findings) gives findings: its
`capabilities` are in the 1.1 form.

Findings do not change the rule on effort levels. Both peers read the evidence as the connector gave
it.

### What an older host is told

A host that predates 1.2 reads only the capabilities. They MUST deny what the evidence denies, so
that it is never told more than a newer one:

- a denied feature is `false` or `no`;
- a denied `reasoningEffort` is given as `false`, because its absence means yes for a model that
  reasons;
- a limit is never above the ceiling of the evidence;
- in `sources`, the origin of such a value is the one of the fact that gives it. When it comes from the
  connector, the origin is `default`: the provider did not state it.

The schemas do not check these rules. `entryWithinEvidence(entry)` applies them, and the
`@synaplug/sdk` runtime does so for every entry. It never allows a feature or raises a limit.

A connector still gives a usable value for each required capability, with the source `default` for
an estimate. It leaves out a model for which it has none.

In the `capabilities` of `ai.chat`, a host that does not know a limit sends the 1.1 value with the
source `default`, or leaves `capabilities` out.

## `ai.listModels`

A request from the host to the connector: list the models a connection offers.

### Params (`listModelsParamsSchema`)

| Field          | Type   | Required | Constraints    | Description             |
| -------------- | ------ | -------- | -------------- | ----------------------- |
| `connectionId` | string | yes      | 1 to 256 chars | The connection to list. |

### Result (`listModelsResultSchema`, type `ListModelsResult`)

| Field    | Type                                  | Required | Constraints                                    |
| -------- | ------------------------------------- | -------- | ---------------------------------------------- |
| `models` | array of [`ModelEntry`](#model-entry) | yes      | at most 2,000 items (`PROTOCOL_LIMITS.models`) |

### Model entry

`modelEntrySchema`, type `ModelEntry`.

| Field                   | Type                                 | Required | Constraints                               | Description                                                                                      |
| ----------------------- | ------------------------------------ | -------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `id`                    | string                               | yes      | 1 to 256 chars                            | The model identifier at the provider, without a prefix: the host adds the prefix.                |
| `displayName`           | string                               | yes      | 1 to 256 chars                            | The name shown to the user.                                                                      |
| `capabilities`          | [`ModelCapabilities`](#capabilities) | yes      |                                           | What the model supports.                                                                         |
| `origin`                | string                               | yes      | `declared`, `detected` or `manual`        | The origin of the entry.                                                                         |
| `sources`               | per-field origins (v1 keys)          | no       | see [Origin per field](#origin-per-field) | The origin field by field, when the connector knows it (defaults included).                      |
| `extraSources`          | per-field origins (free keys)        | no       | see [Origin per field](#origin-per-field) | 1.1. The origin of the fields tracked since 1.1. `capabilitySourcesOf` merges it with `sources`. |
| `reasoningEffortLevels` | array of effort identifiers          | no       | at most 32 items, distinct                | 1.2. The levels the connector forwards for this model ([Effort levels](#effort-levels)).         |
| `evidence`              | [`ModelEvidence`](#model-evidence)   | no       |                                           | 1.2. What the connector knows about the model, fact by fact.                                     |

> **Unspecified.** The form of the prefix the host adds to `id`, and the rule that builds it, are
> host matters not defined by the protocol. The code does not require model ids to be unique within
> a list, and does not define an order.

When `ai.listModels` fails, the connector answers with a `PROVIDER_ERROR`; see
[Connection state of a failure](#connection-state-of-a-failure).

One malformed entry makes the whole result invalid, as for any result that fails its schema. The
`@synaplug/sdk` runtime then answers `INTERNAL_ERROR` with a message that names the model.

### Effort levels

Protocol 1.2. `reasoningEffortLevels` lists the levels that the host may ask for with
[`ai.chatWithEffort`](ai-chat.md#aichatwitheffort). Each one is an effort identifier
(`effortIdentifierSchema`), unchanged from the provider. A connector leaves out a level that the
pattern of `effortIdentifierSchema` cannot express.

| `reasoningEffortLevels` | Meaning                                                                     |
| ----------------------- | --------------------------------------------------------------------------- |
| absent                  | Unknown. The host sends no explicit level.                                  |
| empty                   | No explicit level.                                                          |
| not empty               | The levels the connector forwards, for this model and this connection only. |

The list says what the connector forwards. It does not say that a host verified it. It may contain
`low`, `medium` and `high`. The capability `reasoningEffort` still describes the field of `ai.chat`.

`effortLevelsOf(entry)` gives the levels a host may send: those of the list, or none when the
[evidence](#model-evidence) of the model denies adjustable effort.

> **Known limitation.** That the levels are distinct is a `zod` refinement: the generated JSON
> Schema does not express it.

### Example

```json
{ "jsonrpc": "2.0", "id": 2, "method": "ai.listModels", "params": { "connectionId": "conn-1" } }
```

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "result": {
    "models": [
      {
        "id": "acme-chat-large",
        "displayName": "Acme Chat Large",
        "capabilities": {
          "contextWindow": 128000,
          "maxOutput": 8192,
          "vision": true,
          "tools": "yes",
          "forcedToolChoice": "unknown",
          "reasoning": false,
          "promptCache": true,
          "streaming": true,
          "pricing": {
            "inputPerMTokUsd": 3,
            "outputPerMTokUsd": 15,
            "cachedInputPerMTokUsd": 0.3,
            "cacheWritePerMTokUsd": 3.75
          },
          "costPerCall": "metered"
        },
        "origin": "declared",
        "sources": { "forcedToolChoice": "default" },
        "extraSources": { "pricing": "declared", "costPerCall": "declared" }
      },
      {
        "id": "acme-image-1",
        "displayName": "Acme Image",
        "capabilities": {
          "contextWindow": 4096,
          "maxOutput": 1,
          "vision": true,
          "tools": "no",
          "forcedToolChoice": "no",
          "reasoning": false,
          "promptCache": false,
          "streaming": false,
          "text": false,
          "imageGeneration": {
            "sizes": ["1024x1024", "1536x1024", "auto"],
            "qualities": ["low", "high"],
            "outputFormats": ["png", "jpeg"],
            "supportsTransparency": true,
            "supportsEdit": true,
            "supportsMultipleOutputs": true,
            "maxImagesPerCall": 4,
            "approxLatencySeconds": 20,
            "maxReferenceImages": 4,
            "priceUsd": [
              { "size": "1024x1024", "quality": "low", "usd": 0.01 },
              { "size": "1024x1024", "quality": "high", "usd": 0.17 }
            ]
          },
          "costPerCall": "metered"
        },
        "origin": "declared",
        "extraSources": { "text": "declared", "imageGeneration": "declared" }
      }
    ]
  }
}
```

An image-only model must still fill the required v1 capabilities (`contextWindow`, `maxOutput` and
the rest); the values above are placeholders.

> **Known limitation.** `ModelCapabilities` keeps the text fields required for every model, so a
> model with `text: false` must declare a context window, an output length and tool support it does
> not have. The protocol gives no neutral value for them.

## `ai.testConnection`

A request from the host to the connector: check that a connection works. The connection is either
a saved one, or one as entered and not yet saved (a "Test" action before saving).

### Params (`testConnectionParamsSchema`)

| Field          | Type                                   | Required | Constraints    | Description                                                                                                           |
| -------------- | -------------------------------------- | -------- | -------------- | --------------------------------------------------------------------------------------------------------------------- |
| `connectionId` | string                                 | yes      | 1 to 256 chars | The connection to test. With `draft`: the id of the connection being edited, or an identifier generated for the test. |
| `draft`        | [`ConnectionDraft`](#connection-draft) | no       |                | The connection as entered, for this single call only.                                                                 |

### Connection draft

`connectionDraftSchema`, type `ConnectionDraft`: a connection as entered, with its non-secret
fields and its secrets, supplied for this single call only.

| Field      | Type   | Required | Constraints                                                                    | Description                  |
| ---------- | ------ | -------- | ------------------------------------------------------------------------------ | ---------------------------- |
| `name`     | string | yes      | 1 to 200 chars                                                                 | The connection name.         |
| `settings` | object | yes      | keys at most 64 chars; values: string (at most 4,096 chars), number or boolean | The non-secret field values. |
| `secrets`  | object | yes      | keys at most 64 chars; values: string (at most 65,536 chars) or `null`         | The secret field values.     |

> **Unspecified.** The code does not say what `null` means for a draft secret (no value, or "keep
> the stored value"), whether the connector reads the draft secrets instead of calling
> `host.secrets.get`, nor that the connector must not keep the draft after the call. It does not
> say whether a test may make a paid call to the provider.

### Result (`testConnectionResultSchema`, type `TestConnectionResult`)

| Field        | Type    | Required | Constraints                        | Description                                   |
| ------------ | ------- | -------- | ---------------------------------- | --------------------------------------------- |
| `state`      | string  | yes      | one of `CONNECTION_STATES` (below) | The state of the connection.                  |
| `detail`     | string  | no       | at most 512 chars                  | A short explanation.                          |
| `modelCount` | integer | no       | 0 to 2,000                         | The number of models a successful test found. |

### Connection states

`CONNECTION_STATES` (type `ConnectionState`): `ok`, `auth`, `unreachable`, `incompatible`. The code
reads them through `connectionStateOfFailure`:

| State          | Meaning                                                       |
| -------------- | ------------------------------------------------------------- |
| `ok`           | The connection works.                                         |
| `auth`         | The credentials were rejected.                                |
| `unreachable`  | The provider could not be reached, or did not answer in time. |
| `incompatible` | Any other failure.                                            |

The `design.mockup` family uses the same four states for its own connection test.

> **Unspecified.** The code does not say whether `ai.testConnection` reports a failure only through
> `state`, or may also fail with a `PROVIDER_ERROR`, nor whether `modelCount` may appear when
> `state` is not `ok`.

### Example

The host tests a connection being entered, before saving it.

```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "method": "ai.testConnection",
  "params": {
    "connectionId": "draft-5f2c",
    "draft": {
      "name": "Acme (work)",
      "settings": { "baseUrl": "https://api.example.org/v1", "timeoutSeconds": 30 },
      "secrets": { "apiKey": "example-secret" }
    }
  }
}
```

```json
{ "jsonrpc": "2.0", "id": 3, "result": { "state": "ok", "modelCount": 2 } }
```

With a rejected key, the connector reports the state instead:

```json
{ "jsonrpc": "2.0", "id": 3, "result": { "state": "auth", "detail": "The API key was rejected." } }
```

## Connection state of a failure

A failure of `ai.listModels` or `ai.probeModel` tells the state of the connection. The connector
answers with a `PROVIDER_ERROR` ([Errors](ai-chat.md#provider_error)), and
`connectionStateOfFailure(kind)` turns its `kind` into a state other than `ok`:

| `ProviderErrorData.kind`   | State          |
| -------------------------- | -------------- |
| `AUTH_ERROR`               | `auth`         |
| `NETWORK_ERROR`, `TIMEOUT` | `unreachable`  |
| any other kind             | `incompatible` |

`providerCode` carries the short detail.

```json
{
  "jsonrpc": "2.0",
  "id": 4,
  "error": {
    "code": -32001,
    "message": "unauthorized",
    "data": { "kind": "AUTH_ERROR", "status": 401, "providerCode": "invalid_api_key" }
  }
}
```

Here `connectionStateOfFailure("AUTH_ERROR")` gives `auth`.

> **Known limitation.** Transient failures map to `incompatible`: a `RATE_LIMIT`, `SERVER_ERROR`,
> `QUOTA_EXHAUSTED`, `CREDIT_EXHAUSTED` or `STREAM_INTERRUPTED` during a listing or a probe gives
> the same state as a provider that does not speak the expected API.

> **Unspecified.** `connectionStateOfFailure` is a helper of the package. The code does not say
> whether a host must map failures this way, or may use its own mapping (for example one that
> treats a `RATE_LIMIT` as a passing failure).

## `ai.probeModel`

A request from the host to the connector: run real checks on one model and report what they
observed.

### Params (`probeModelParamsSchema`)

| Field          | Type   | Required | Constraints    | Description         |
| -------------- | ------ | -------- | -------------- | ------------------- |
| `connectionId` | string | yes      | 1 to 256 chars | The connection.     |
| `model`        | string | yes      | 1 to 256 chars | The model to probe. |

### Result (`probeModelResultSchema`, type `ProbeModelResult`)

| Field          | Type                                 | Required | Constraints       | Description                               |
| -------------- | ------------------------------------ | -------- | ----------------- | ----------------------------------------- |
| `capabilities` | [`ModelCapabilities`](#capabilities) | yes      |                   | The model's capabilities after the probe. |
| `detail`       | string                               | no       | at most 512 chars | A short explanation.                      |
| `observed`     | [`ProbeObserved`](#probe-findings)   | no       |                   | What the checks observed.                 |

### Probe findings

`probeObservedSchema`, type `ProbeObserved`: what a real probe observed. A verdict is one of
`PROBE_VERDICTS`: `yes`, `no`, or `unknown` when nothing is proven.

| Field              | Type    | Required | Constraints                                                                                                | Description                                  |
| ------------------ | ------- | -------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `tools`            | string  | yes      | `yes`, `no` or `unknown`                                                                                   | Verdict on tool calls.                       |
| `forcedToolChoice` | string  | yes      | `yes`, `no` or `unknown`                                                                                   | Verdict on a forced tool choice.             |
| `vision`           | string  | yes      | `yes`, `no` or `unknown`                                                                                   | Verdict on image input.                      |
| `usage`            | boolean | yes      |                                                                                                            | Whether the provider returned usage.         |
| `reasoning`        | boolean | yes      |                                                                                                            | Whether reasoning was seen.                  |
| `durationsMs`      | object  | yes      | keys `tools`, `forcedToolChoice`, `vision`, each optional; values: integers ≥ 0; any other key is rejected | The duration of each check, in milliseconds. |

> **Unspecified.** The code does not define which calls a probe makes, whether they cost money, nor
> how long a probe may take. The result carries no per-field origin: the code does not say which of
> the returned `capabilities` the host marks `detected`, nor how it merges them with the stored
> entry (the host's view passed to `ai.chat` has "probe findings applied"). A failed probe is
> reported as a `PROVIDER_ERROR` ([above](#connection-state-of-a-failure)).

### Example

```json
{
  "jsonrpc": "2.0",
  "id": 5,
  "method": "ai.probeModel",
  "params": { "connectionId": "conn-1", "model": "acme-chat-large" }
}
```

```json
{
  "jsonrpc": "2.0",
  "id": 5,
  "result": {
    "capabilities": {
      "contextWindow": 128000,
      "maxOutput": 8192,
      "vision": true,
      "tools": "yes",
      "forcedToolChoice": "yes",
      "reasoning": false,
      "promptCache": true,
      "streaming": true
    },
    "detail": "3 checks run.",
    "observed": {
      "tools": "yes",
      "forcedToolChoice": "yes",
      "vision": "yes",
      "usage": true,
      "reasoning": false,
      "durationsMs": { "tools": 840, "forcedToolChoice": 910, "vision": 1320 }
    }
  }
}
```

## Limits

| Bound                                    | Value                        | Name                          |
| ---------------------------------------- | ---------------------------- | ----------------------------- |
| `connectionId`, `model`, `ModelEntry.id` | 1 to 256 chars               | `PROTOCOL_LIMITS.idChars`     |
| Models per listing, `modelCount`         | 2,000                        | `PROTOCOL_LIMITS.models`      |
| `displayName`                            | 1 to 256 chars               |                               |
| `detail` (test and probe)                | 512 chars                    |                               |
| Draft `name`                             | 1 to 200 chars               |                               |
| Draft setting value                      | 4,096 chars                  |                               |
| Draft secret value                       | 65,536 chars                 | `PROTOCOL_LIMITS.secretChars` |
| Draft setting and secret names           | 64 chars                     |                               |
| Prices per million tokens                | 0 to 100,000                 |                               |
| `extraSources` keys                      | 32                           |                               |
| Image prices                             | 128 entries, 0 to 1,000 each |                               |

> **Unspecified.** The number of entries in a draft's `settings` and `secrets` is not bounded.
