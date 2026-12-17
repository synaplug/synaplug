[@synaplug/protocol](../../README.md) / [@synaplug/protocol](../README.md) / effortLevelsOf

# Function: effortLevelsOf()

> **effortLevelsOf**(`entry`): readonly `string`[]

Protocol 1.2: the levels a host may send for a model. Evidence that effort is
not adjustable wins over `reasoningEffortLevels`.

## Parameters

### entry

#### capabilities

\{ `contextWindow`: `number`; `costPerCall?`: `"none"` \| `"metered"`; `forcedToolChoice`: `"unknown"` \| `"yes"` \| `"no"`; `imageGeneration?`: \{ `approxLatencySeconds`: `number`; `maxImagesPerCall`: `number`; `maxReferenceImages?`: `number`; `outputFormats`: `string`[]; `priceUsd?`: `object`[]; `qualities`: `string`[]; `sizes`: `string`[]; `supportsEdit`: `boolean`; `supportsMultipleOutputs`: `boolean`; `supportsTransparency`: `boolean`; \}; `maxOutput`: `number`; `pricing?`: \{ `cachedInputPerMTokUsd?`: `number`; `cacheWritePerMTokUsd?`: `number`; `inputPerMTokUsd`: `number`; `outputPerMTokUsd`: `number`; \}; `promptCache`: `boolean`; `reasoning`: `boolean`; `reasoningEffort?`: `boolean`; `streaming`: `boolean`; `text?`: `boolean`; `tools`: `"unknown"` \| `"yes"` \| `"no"`; `vision`: `boolean`; \} = `modelCapabilitiesSchema`

What the model supports ([modelCapabilitiesSchema](../variables/modelCapabilitiesSchema.md)).

#### capabilities.contextWindow

`number` = `...`

The size of the context window, an integer ≥ 1 (tokens, by its use; the unit is
not stated).

#### capabilities.costPerCall?

`"none"` \| `"metered"` = `...`

Protocol 1.1: per-call cost (`COST_PER_CALL`); when absent, unknown.

#### capabilities.forcedToolChoice

`"unknown"` \| `"yes"` \| `"no"` = `...`

Forced tool choice (`required` and a named function): `unknown` until tried.

#### capabilities.imageGeneration?

\{ `approxLatencySeconds`: `number`; `maxImagesPerCall`: `number`; `maxReferenceImages?`: `number`; `outputFormats`: `string`[]; `priceUsd?`: `object`[]; `qualities`: `string`[]; `sizes`: `string`[]; `supportsEdit`: `boolean`; `supportsMultipleOutputs`: `boolean`; `supportsTransparency`: `boolean`; \} = `...`

Protocol 1.1: the model generates images (`ai.generateImage`), with these settings.

#### capabilities.imageGeneration.approxLatencySeconds

`number` = `...`

The approximate duration of one call, in seconds: a number from 0 to
3,600. Its meaning beyond "approximate" is not specified.

#### capabilities.imageGeneration.maxImagesPerCall

`number` = `...`

The most images one call may request: an integer from 1 to 16.

#### capabilities.imageGeneration.maxReferenceImages?

`number` = `...`

Reference images accepted per call; absent: none. An integer from 0 to 16.

#### capabilities.imageGeneration.outputFormats

`string`[] = `listed`

The accepted values of `outputFormat`: 0 to 32 setting values.

#### capabilities.imageGeneration.priceUsd?

`object`[] = `...`

Absent: unknown price (never zero). The price of one image by size and
quality ([imagePriceSchema](../variables/imagePriceSchema.md)), at most 128 entries.

#### capabilities.imageGeneration.qualities

`string`[] = `listed`

The accepted values of `quality`: 0 to 32 setting values.

#### capabilities.imageGeneration.sizes

`string`[] = `...`

The accepted values of `size`: 1 to 32 setting values.

#### capabilities.imageGeneration.supportsEdit

`boolean` = `...`

Editing a given image (`ai.editImage`), if the connector also declares `image-edit`.

#### capabilities.imageGeneration.supportsMultipleOutputs

`boolean` = `...`

The model can return several images for one call.

#### capabilities.imageGeneration.supportsTransparency

`boolean` = `...`

The model can produce a transparent background.

#### capabilities.maxOutput

`number` = `...`

The maximum length of an answer, an integer ≥ 1 (tokens, by its use; the unit is
not stated).

#### capabilities.pricing?

\{ `cachedInputPerMTokUsd?`: `number`; `cacheWritePerMTokUsd?`: `number`; `inputPerMTokUsd`: `number`; `outputPerMTokUsd`: `number`; \} = `...`

Protocol 1.1: the model's declared price (`modelPricingSchema`).

#### capabilities.pricing.cachedInputPerMTokUsd?

`number` = `...`

The price of one million input tokens read from the cache, 0 to 100,000
US dollars. When absent, [estimateChatCost](estimateChatCost.md) bills cache reads at
`inputPerMTokUsd`.

#### capabilities.pricing.cacheWritePerMTokUsd?

`number` = `...`

The price of one million input tokens written to the cache, 0 to 100,000
US dollars (some providers bill cache writes separately). When absent,
[estimateChatCost](estimateChatCost.md) bills cache writes at `inputPerMTokUsd`.

#### capabilities.pricing.inputPerMTokUsd

`number` = `...`

The price of one million input tokens, 0 to 100,000 US dollars.

#### capabilities.pricing.outputPerMTokUsd

`number` = `...`

The price of one million output tokens, 0 to 100,000 US dollars.

#### capabilities.promptCache

`boolean` = `...`

The model has a prompt cache.

#### capabilities.reasoning

`boolean` = `...`

The model reasons.

#### capabilities.reasoningEffort?

`boolean` = `...`

The connector forwards the reasoning effort to the provider; when absent, it does so if `reasoning`.

#### capabilities.streaming

`boolean` = `...`

The model can stream its answer.

#### capabilities.text?

`boolean` = `...`

Protocol 1.1: the model answers with text (`ai.chat`). Absent: true. A
model that only produces images is `false`: the host routes no agent to
it.

#### capabilities.tools

`"unknown"` \| `"yes"` \| `"no"` = `...`

The model can call tools: `yes`, `no` or `unknown`.

#### capabilities.vision

`boolean` = `...`

The model accepts images.

#### displayName

`string` = `...`

The name shown to the user, 1 to 256 characters.

#### evidence?

\{ `adapter`: \{ `contextWindow?`: `number`; `forcedToolChoice?`: `boolean`; `maxOutput?`: `number`; `promptCache?`: `boolean`; `reasoning?`: `boolean`; `reasoningEffort?`: `boolean`; `streaming?`: `boolean`; `temperature?`: `boolean`; `tools?`: `boolean`; `vision?`: `boolean`; \}; `native`: \{ `contextWindow?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `number`; \}; `forcedToolChoice?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \}; `maxOutput?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `number`; \}; `promptCache?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \}; `reasoning?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \}; `reasoningEffort?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \}; `streaming?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \}; `temperature?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \}; `tools?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \}; `vision?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \}; \}; \} = `...`

Protocol 1.2: [modelEvidenceSchema](../variables/modelEvidenceSchema.md). Absent: read `capabilities` as in 1.1.

#### evidence.adapter

\{ `contextWindow?`: `number`; `forcedToolChoice?`: `boolean`; `maxOutput?`: `number`; `promptCache?`: `boolean`; `reasoning?`: `boolean`; `reasoningEffort?`: `boolean`; `streaming?`: `boolean`; `temperature?`: `boolean`; `tools?`: `boolean`; `vision?`: `boolean`; \} = `...`

What the connector can carry on this connection: a ceiling, or whether it forwards the feature.

#### evidence.adapter.contextWindow?

`number` = `...`

#### evidence.adapter.forcedToolChoice?

`boolean` = `...`

#### evidence.adapter.maxOutput?

`number` = `...`

#### evidence.adapter.promptCache?

`boolean` = `...`

#### evidence.adapter.reasoning?

`boolean` = `...`

#### evidence.adapter.reasoningEffort?

`boolean` = `...`

#### evidence.adapter.streaming?

`boolean` = `...`

#### evidence.adapter.temperature?

`boolean` = `...`

#### evidence.adapter.tools?

`boolean` = `...`

#### evidence.adapter.vision?

`boolean` = `...`

#### evidence.native

\{ `contextWindow?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `number`; \}; `forcedToolChoice?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \}; `maxOutput?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `number`; \}; `promptCache?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \}; `reasoning?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \}; `reasoningEffort?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \}; `streaming?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \}; `temperature?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \}; `tools?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \}; `vision?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \}; \} = `...`

Facts about this exact model on this endpoint, each with its origin. Limits count tokens.

#### evidence.native.contextWindow?

\{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `number`; \} = `...`

#### evidence.native.contextWindow.source

`"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### evidence.native.contextWindow.value

`number` = `...`

#### evidence.native.forcedToolChoice?

\{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \} = `...`

#### evidence.native.forcedToolChoice.source

`"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### evidence.native.forcedToolChoice.value

`boolean` = `...`

#### evidence.native.maxOutput?

\{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `number`; \} = `...`

#### evidence.native.maxOutput.source

`"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### evidence.native.maxOutput.value

`number` = `...`

#### evidence.native.promptCache?

\{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \} = `...`

#### evidence.native.promptCache.source

`"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### evidence.native.promptCache.value

`boolean` = `...`

#### evidence.native.reasoning?

\{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \} = `...`

#### evidence.native.reasoning.source

`"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### evidence.native.reasoning.value

`boolean` = `...`

#### evidence.native.reasoningEffort?

\{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \} = `...`

#### evidence.native.reasoningEffort.source

`"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### evidence.native.reasoningEffort.value

`boolean` = `...`

#### evidence.native.streaming?

\{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \} = `...`

#### evidence.native.streaming.source

`"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### evidence.native.streaming.value

`boolean` = `...`

#### evidence.native.temperature?

\{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \} = `...`

#### evidence.native.temperature.source

`"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### evidence.native.temperature.value

`boolean` = `...`

#### evidence.native.tools?

\{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \} = `...`

#### evidence.native.tools.source

`"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### evidence.native.tools.value

`boolean` = `...`

#### evidence.native.vision?

\{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \} = `...`

#### evidence.native.vision.source

`"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### evidence.native.vision.value

`boolean` = `...`

#### extraSources?

`Record`\<`string`, `"default"` \| `"declared"` \| `"detected"` \| `"manual"`\> = `...`

Protocol 1.1: the origin of the capabilities tracked after v1 (`capabilitySourcesOf` merges them).

#### id

`string`

The model identifier at the provider, without a prefix (the host adds the prefix).
1 to 256 characters (`PROTOCOL_LIMITS.idChars`).

#### origin

`"declared"` \| `"detected"` \| `"manual"` = `...`

The origin of the entry: one of [CAPABILITY\_ORIGINS](../variables/CAPABILITY_ORIGINS.md).

#### reasoningEffortLevels?

`string`[] = `...`

Protocol 1.2: the levels the connector forwards for this model and this
connection, at most 32, distinct. Absent: unknown. Empty: none.

#### sources?

`Partial`\<`Record`\<`"tools"` \| `"contextWindow"` \| `"maxOutput"` \| `"vision"` \| `"forcedToolChoice"` \| `"reasoning"`, `"default"` \| `"declared"` \| `"detected"` \| `"manual"`\>\> = `...`

The origin field by field, when the connector knows it (defaults included).

## Returns

readonly `string`[]
