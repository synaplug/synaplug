[@synaplug/protocol](../../README.md) / [@synaplug/protocol](../README.md) / REQUEST\_SCHEMAS

# Variable: REQUEST\_SCHEMAS

> `const` **REQUEST\_SCHEMAS**: `object`

The schemas of every request, by method: `params` and `result`.

[IMAGE\_REQUEST\_SCHEMAS](IMAGE_REQUEST_SCHEMAS.md) and [MOCKUP\_REQUEST\_SCHEMAS](MOCKUP_REQUEST_SCHEMAS.md) are merged
into it. `$/ping` and `shutdown` take no params: their params schema accepts
only `undefined`, so a request with a `params` member (even `null` or `{}`)
fails with `INVALID_PARAMS`. A result schema of `z.null()` means that the
result must be `null`. The reference peer checks every outgoing request,
every handler result and every incoming message against this table.

## Type Declaration

### $/ping

> `readonly` **$/ping**: `object`

#### $/ping.params

> `readonly` **params**: `ZodUndefined`

#### $/ping.result

> `readonly` **result**: `ZodObject`\<\{ `ok`: `ZodLiteral`\<`true`\>; \}, `$strip`\> = `pingResultSchema`

#### ai.chat

> `readonly` **ai.chat**: `object`

#### ai.chat.params

> `readonly` **params**: `ZodObject`\<\{ `capabilities`: `ZodOptional`\<`ZodObject`\<\{ `extraSources`: `ZodOptional`\<`ZodRecord`\<`ZodString`, `ZodEnum`\<\{ `declared`: ...; `default`: ...; `detected`: ...; `manual`: ...; \}\>\>\>; `sources`: `ZodRecord`\<`ZodEnum`\<\{ `contextWindow`: ...; `forcedToolChoice`: ...; `maxOutput`: ...; `reasoning`: ...; `tools`: ...; `vision`: ...; \}\> & `$partial`, `ZodEnum`\<\{ `declared`: `"declared"`; `default`: `"default"`; `detected`: `"detected"`; `manual`: `"manual"`; \}\>\>; `values`: `ZodObject`\<\{ `contextWindow`: `ZodNumber`; `costPerCall`: `ZodOptional`\<`ZodEnum`\<...\>\>; `forcedToolChoice`: `ZodEnum`\<\{ `no`: ...; `unknown`: ...; `yes`: ...; \}\>; `imageGeneration`: `ZodOptional`\<`ZodObject`\<..., ...\>\>; `maxOutput`: `ZodNumber`; `pricing`: `ZodOptional`\<`ZodObject`\<..., ...\>\>; `promptCache`: `ZodBoolean`; `reasoning`: `ZodBoolean`; `reasoningEffort`: `ZodOptional`\<`ZodBoolean`\>; `streaming`: `ZodBoolean`; `text`: `ZodOptional`\<`ZodBoolean`\>; `tools`: `ZodEnum`\<\{ `no`: ...; `unknown`: ...; `yes`: ...; \}\>; `vision`: `ZodBoolean`; \}, `$strip`\>; \}, `$strip`\>\>; `connectionId`: `ZodString`; `model`: `ZodString`; `request`: `ZodObject`\<\{ `agentType`: `ZodOptional`\<`ZodString`\>; `maxTokens`: `ZodOptional`\<`ZodNumber`\>; `messages`: `ZodArray`\<`ZodObject`\<\{ `content`: `ZodArray`\<`ZodDiscriminatedUnion`\<..., ...\>\>; `role`: `ZodEnum`\<\{ `assistant`: ...; `user`: ...; \}\>; \}, `$strip`\>\>; `promptCacheKey`: `ZodOptional`\<`ZodString`\>; `reasoningEffort`: `ZodOptional`\<`ZodEnum`\<\{ `high`: `"high"`; `low`: `"low"`; `medium`: `"medium"`; \}\>\>; `stream`: `ZodBoolean`; `systemPrompt`: `ZodString`; `temperature`: `ZodOptional`\<`ZodNumber`\>; `toolChoice`: `ZodOptional`\<`ZodUnion`\<readonly \[`ZodEnum`\<\{ `auto`: ...; `none`: ...; `required`: ...; \}\>, `ZodObject`\<\{ `name`: ...; `type`: ...; \}, `$strip`\>\]\>\>; `tools`: `ZodOptional`\<`ZodArray`\<`ZodObject`\<\{ `description`: `ZodString`; `inputSchema`: `ZodRecord`\<..., ...\>; `name`: `ZodString`; \}, `$strip`\>\>\>; \}, `$strip`\>; \}, `$strip`\> = `chatParamsSchema`

#### ai.chat.result

> `readonly` **result**: `ZodObject`\<\{ `content`: `ZodArray`\<`ZodDiscriminatedUnion`\<\[`ZodObject`\<\{ `cache_control`: `ZodOptional`\<`ZodObject`\<..., ...\>\>; `text`: `ZodString`; `type`: `ZodLiteral`\<`"text"`\>; \}, `$strip`\>, `ZodObject`\<\{ `cache_control`: `ZodOptional`\<`ZodObject`\<..., ...\>\>; `source`: `ZodObject`\<\{ `data`: ...; `mediaType`: ...; `type`: ...; \}, `$strip`\>; `type`: `ZodLiteral`\<`"image"`\>; \}, `$strip`\>, `ZodObject`\<\{ `cache_control`: `ZodOptional`\<`ZodObject`\<..., ...\>\>; `id`: `ZodString`; `input`: `ZodRecord`\<`ZodString`, `ZodUnknown`\>; `name`: `ZodString`; `type`: `ZodLiteral`\<`"tool_use"`\>; \}, `$strip`\>, `ZodObject`\<\{ `cache_control`: `ZodOptional`\<`ZodObject`\<..., ...\>\>; `content`: `ZodString`; `is_error`: `ZodOptional`\<`ZodBoolean`\>; `tool_use_id`: `ZodString`; `type`: `ZodLiteral`\<`"tool_result"`\>; \}, `$strip`\>, `ZodObject`\<\{ `cache_control`: `ZodOptional`\<`ZodObject`\<..., ...\>\>; `data`: `ZodString`; `provider`: `ZodString`; `type`: `ZodLiteral`\<`"provider_state"`\>; \}, `$strip`\>\], `"type"`\>\>; `finishReason`: `ZodOptional`\<`ZodEnum`\<\{ `max_tokens`: `"max_tokens"`; `stop`: `"stop"`; `tool_use`: `"tool_use"`; \}\>\>; `usage`: `ZodOptional`\<`ZodObject`\<\{ `cacheCreationInputTokens`: `ZodOptional`\<`ZodNumber`\>; `cacheReadInputTokens`: `ZodOptional`\<`ZodNumber`\>; `inputExcludesCache`: `ZodOptional`\<`ZodLiteral`\<`true`\>\>; `inputTokens`: `ZodNumber`; `outputTokens`: `ZodNumber`; `priceUsd`: `ZodOptional`\<`ZodNumber`\>; `reasoningTokens`: `ZodOptional`\<`ZodNumber`\>; \}, `$strip`\>\>; \}, `$strip`\> = `chatResultSchema`

#### ai.chatWithEffort

> `readonly` **ai.chatWithEffort**: `object`

#### ai.chatWithEffort.params

> `readonly` **params**: `ZodObject`\<\{ `capabilities`: `ZodOptional`\<`ZodObject`\<\{ `extraSources`: `ZodOptional`\<`ZodRecord`\<`ZodString`, `ZodEnum`\<\{ `declared`: ...; `default`: ...; `detected`: ...; `manual`: ...; \}\>\>\>; `sources`: `ZodRecord`\<`ZodEnum`\<\{ `contextWindow`: ...; `forcedToolChoice`: ...; `maxOutput`: ...; `reasoning`: ...; `tools`: ...; `vision`: ...; \}\> & `$partial`, `ZodEnum`\<\{ `declared`: `"declared"`; `default`: `"default"`; `detected`: `"detected"`; `manual`: `"manual"`; \}\>\>; `values`: `ZodObject`\<\{ `contextWindow`: `ZodNumber`; `costPerCall`: `ZodOptional`\<`ZodEnum`\<...\>\>; `forcedToolChoice`: `ZodEnum`\<\{ `no`: ...; `unknown`: ...; `yes`: ...; \}\>; `imageGeneration`: `ZodOptional`\<`ZodObject`\<..., ...\>\>; `maxOutput`: `ZodNumber`; `pricing`: `ZodOptional`\<`ZodObject`\<..., ...\>\>; `promptCache`: `ZodBoolean`; `reasoning`: `ZodBoolean`; `reasoningEffort`: `ZodOptional`\<`ZodBoolean`\>; `streaming`: `ZodBoolean`; `text`: `ZodOptional`\<`ZodBoolean`\>; `tools`: `ZodEnum`\<\{ `no`: ...; `unknown`: ...; `yes`: ...; \}\>; `vision`: `ZodBoolean`; \}, `$strip`\>; \}, `$strip`\>\>; `connectionId`: `ZodString`; `model`: `ZodString`; `request`: `ZodObject`\<\{ `agentType`: `ZodOptional`\<`ZodString`\>; `maxTokens`: `ZodOptional`\<`ZodNumber`\>; `messages`: `ZodArray`\<`ZodObject`\<\{ `content`: `ZodArray`\<`ZodDiscriminatedUnion`\<..., ...\>\>; `role`: `ZodEnum`\<\{ `assistant`: ...; `user`: ...; \}\>; \}, `$strip`\>\>; `promptCacheKey`: `ZodOptional`\<`ZodString`\>; `reasoningEffort`: `ZodString`; `stream`: `ZodBoolean`; `systemPrompt`: `ZodString`; `temperature`: `ZodOptional`\<`ZodNumber`\>; `toolChoice`: `ZodOptional`\<`ZodUnion`\<readonly \[`ZodEnum`\<\{ `auto`: ...; `none`: ...; `required`: ...; \}\>, `ZodObject`\<\{ `name`: ...; `type`: ...; \}, `$strip`\>\]\>\>; `tools`: `ZodOptional`\<`ZodArray`\<`ZodObject`\<\{ `description`: `ZodString`; `inputSchema`: `ZodRecord`\<..., ...\>; `name`: `ZodString`; \}, `$strip`\>\>\>; \}, `$strip`\>; \}, `$strip`\> = `chatWithEffortParamsSchema`

#### ai.chatWithEffort.result

> `readonly` **result**: `ZodObject`\<\{ `content`: `ZodArray`\<`ZodDiscriminatedUnion`\<\[`ZodObject`\<\{ `cache_control`: `ZodOptional`\<`ZodObject`\<..., ...\>\>; `text`: `ZodString`; `type`: `ZodLiteral`\<`"text"`\>; \}, `$strip`\>, `ZodObject`\<\{ `cache_control`: `ZodOptional`\<`ZodObject`\<..., ...\>\>; `source`: `ZodObject`\<\{ `data`: ...; `mediaType`: ...; `type`: ...; \}, `$strip`\>; `type`: `ZodLiteral`\<`"image"`\>; \}, `$strip`\>, `ZodObject`\<\{ `cache_control`: `ZodOptional`\<`ZodObject`\<..., ...\>\>; `id`: `ZodString`; `input`: `ZodRecord`\<`ZodString`, `ZodUnknown`\>; `name`: `ZodString`; `type`: `ZodLiteral`\<`"tool_use"`\>; \}, `$strip`\>, `ZodObject`\<\{ `cache_control`: `ZodOptional`\<`ZodObject`\<..., ...\>\>; `content`: `ZodString`; `is_error`: `ZodOptional`\<`ZodBoolean`\>; `tool_use_id`: `ZodString`; `type`: `ZodLiteral`\<`"tool_result"`\>; \}, `$strip`\>, `ZodObject`\<\{ `cache_control`: `ZodOptional`\<`ZodObject`\<..., ...\>\>; `data`: `ZodString`; `provider`: `ZodString`; `type`: `ZodLiteral`\<`"provider_state"`\>; \}, `$strip`\>\], `"type"`\>\>; `finishReason`: `ZodOptional`\<`ZodEnum`\<\{ `max_tokens`: `"max_tokens"`; `stop`: `"stop"`; `tool_use`: `"tool_use"`; \}\>\>; `reportedReasoningEffort`: `ZodOptional`\<`ZodString`\>; `usage`: `ZodOptional`\<`ZodObject`\<\{ `cacheCreationInputTokens`: `ZodOptional`\<`ZodNumber`\>; `cacheReadInputTokens`: `ZodOptional`\<`ZodNumber`\>; `inputExcludesCache`: `ZodOptional`\<`ZodLiteral`\<`true`\>\>; `inputTokens`: `ZodNumber`; `outputTokens`: `ZodNumber`; `priceUsd`: `ZodOptional`\<`ZodNumber`\>; `reasoningTokens`: `ZodOptional`\<`ZodNumber`\>; \}, `$strip`\>\>; \}, `$strip`\> = `chatWithEffortResultSchema`

#### ai.editImage

> `readonly` **ai.editImage**: `object`

Edits a given image according to a prompt (feature `image-edit`).

#### ai.editImage.params

> `readonly` **params**: `ZodObject`\<\{ `background`: `ZodOptional`\<`ZodString`\>; `connectionId`: `ZodString`; `image`: `ZodCustom`\<`Uint8Array`\<`ArrayBufferLike`\>, `Uint8Array`\<`ArrayBufferLike`\>\>; `model`: `ZodString`; `n`: `ZodNumber`; `outputFormat`: `ZodOptional`\<`ZodString`\>; `prompt`: `ZodString`; `quality`: `ZodOptional`\<`ZodString`\>; `references`: `ZodOptional`\<`ZodArray`\<`ZodCustom`\<`Uint8Array`\<`ArrayBufferLike`\>, `Uint8Array`\<`ArrayBufferLike`\>\>\>\>; `seed`: `ZodOptional`\<`ZodNumber`\>; `size`: `ZodString`; \}, `$strip`\> = `editImageParamsSchema`

#### ai.editImage.result

> `readonly` **result**: `ZodObject`\<\{ `images`: `ZodArray`\<`ZodObject`\<\{ `data`: `ZodCustom`\<`Uint8Array`\<`ArrayBufferLike`\>, `Uint8Array`\<`ArrayBufferLike`\>\>; `mediaType`: `ZodString`; \}, `$strip`\>\>; `revisedPrompt`: `ZodOptional`\<`ZodString`\>; `usage`: `ZodObject`\<\{ `images`: `ZodNumber`; `priceUsd`: `ZodOptional`\<`ZodNumber`\>; \}, `$strip`\>; \}, `$strip`\> = `generateImageResultSchema`

#### ai.generateImage

> `readonly` **ai.generateImage**: `object`

Generates images from a prompt (feature `image-generation`).

#### ai.generateImage.params

> `readonly` **params**: `ZodObject`\<\{ `background`: `ZodOptional`\<`ZodString`\>; `connectionId`: `ZodString`; `model`: `ZodString`; `n`: `ZodNumber`; `outputFormat`: `ZodOptional`\<`ZodString`\>; `prompt`: `ZodString`; `quality`: `ZodOptional`\<`ZodString`\>; `references`: `ZodOptional`\<`ZodArray`\<`ZodCustom`\<`Uint8Array`\<`ArrayBufferLike`\>, `Uint8Array`\<`ArrayBufferLike`\>\>\>\>; `seed`: `ZodOptional`\<`ZodNumber`\>; `size`: `ZodString`; \}, `$strip`\> = `generateImageParamsSchema`

#### ai.generateImage.result

> `readonly` **result**: `ZodObject`\<\{ `images`: `ZodArray`\<`ZodObject`\<\{ `data`: `ZodCustom`\<`Uint8Array`\<`ArrayBufferLike`\>, `Uint8Array`\<`ArrayBufferLike`\>\>; `mediaType`: `ZodString`; \}, `$strip`\>\>; `revisedPrompt`: `ZodOptional`\<`ZodString`\>; `usage`: `ZodObject`\<\{ `images`: `ZodNumber`; `priceUsd`: `ZodOptional`\<`ZodNumber`\>; \}, `$strip`\>; \}, `$strip`\> = `generateImageResultSchema`

#### ai.listModels

> `readonly` **ai.listModels**: `object`

#### ai.listModels.params

> `readonly` **params**: `ZodObject`\<\{ `connectionId`: `ZodString`; \}, `$strip`\> = `listModelsParamsSchema`

#### ai.listModels.result

> `readonly` **result**: `ZodObject`\<\{ `models`: `ZodArray`\<`ZodObject`\<\{ `capabilities`: `ZodObject`\<\{ `contextWindow`: `ZodNumber`; `costPerCall`: `ZodOptional`\<`ZodEnum`\<...\>\>; `forcedToolChoice`: `ZodEnum`\<\{ `no`: ...; `unknown`: ...; `yes`: ...; \}\>; `imageGeneration`: `ZodOptional`\<`ZodObject`\<..., ...\>\>; `maxOutput`: `ZodNumber`; `pricing`: `ZodOptional`\<`ZodObject`\<..., ...\>\>; `promptCache`: `ZodBoolean`; `reasoning`: `ZodBoolean`; `reasoningEffort`: `ZodOptional`\<`ZodBoolean`\>; `streaming`: `ZodBoolean`; `text`: `ZodOptional`\<`ZodBoolean`\>; `tools`: `ZodEnum`\<\{ `no`: ...; `unknown`: ...; `yes`: ...; \}\>; `vision`: `ZodBoolean`; \}, `$strip`\>; `displayName`: `ZodString`; `evidence`: `ZodOptional`\<`ZodObject`\<\{ `adapter`: `ZodObject`\<..., ...\>; `native`: `ZodObject`\<..., ...\>; \}, `$strip`\>\>; `extraSources`: `ZodOptional`\<`ZodRecord`\<`ZodString`, `ZodEnum`\<\{ `declared`: ...; `default`: ...; `detected`: ...; `manual`: ...; \}\>\>\>; `id`: `ZodString`; `origin`: `ZodEnum`\<\{ `declared`: `"declared"`; `detected`: `"detected"`; `manual`: `"manual"`; \}\>; `reasoningEffortLevels`: `ZodOptional`\<`ZodArray`\<`ZodString`\>\>; `sources`: `ZodOptional`\<`ZodRecord`\<`ZodEnum`\<...\> & `$partial`, `ZodEnum`\<\{ `declared`: ...; `default`: ...; `detected`: ...; `manual`: ...; \}\>\>\>; \}, `$strip`\>\>; \}, `$strip`\> = `listModelsResultSchema`

#### ai.probeModel

> `readonly` **ai.probeModel**: `object`

#### ai.probeModel.params

> `readonly` **params**: `ZodObject`\<\{ `connectionId`: `ZodString`; `model`: `ZodString`; \}, `$strip`\> = `probeModelParamsSchema`

#### ai.probeModel.result

> `readonly` **result**: `ZodObject`\<\{ `capabilities`: `ZodObject`\<\{ `contextWindow`: `ZodNumber`; `costPerCall`: `ZodOptional`\<`ZodEnum`\<\{ `metered`: `"metered"`; `none`: `"none"`; \}\>\>; `forcedToolChoice`: `ZodEnum`\<\{ `no`: `"no"`; `unknown`: `"unknown"`; `yes`: `"yes"`; \}\>; `imageGeneration`: `ZodOptional`\<`ZodObject`\<\{ `approxLatencySeconds`: `ZodNumber`; `maxImagesPerCall`: `ZodNumber`; `maxReferenceImages`: `ZodOptional`\<`ZodNumber`\>; `outputFormats`: `ZodArray`\<`ZodString`\>; `priceUsd`: `ZodOptional`\<`ZodArray`\<...\>\>; `qualities`: `ZodArray`\<`ZodString`\>; `sizes`: `ZodArray`\<`ZodString`\>; `supportsEdit`: `ZodBoolean`; `supportsMultipleOutputs`: `ZodBoolean`; `supportsTransparency`: `ZodBoolean`; \}, `$strip`\>\>; `maxOutput`: `ZodNumber`; `pricing`: `ZodOptional`\<`ZodObject`\<\{ `cachedInputPerMTokUsd`: `ZodOptional`\<`ZodNumber`\>; `cacheWritePerMTokUsd`: `ZodOptional`\<`ZodNumber`\>; `inputPerMTokUsd`: `ZodNumber`; `outputPerMTokUsd`: `ZodNumber`; \}, `$strip`\>\>; `promptCache`: `ZodBoolean`; `reasoning`: `ZodBoolean`; `reasoningEffort`: `ZodOptional`\<`ZodBoolean`\>; `streaming`: `ZodBoolean`; `text`: `ZodOptional`\<`ZodBoolean`\>; `tools`: `ZodEnum`\<\{ `no`: `"no"`; `unknown`: `"unknown"`; `yes`: `"yes"`; \}\>; `vision`: `ZodBoolean`; \}, `$strip`\>; `detail`: `ZodOptional`\<`ZodString`\>; `observed`: `ZodOptional`\<`ZodObject`\<\{ `durationsMs`: `ZodRecord`\<`ZodEnum`\<\{ `forcedToolChoice`: ...; `tools`: ...; `vision`: ...; \}\> & `$partial`, `ZodNumber`\>; `forcedToolChoice`: `ZodEnum`\<\{ `no`: `"no"`; `unknown`: `"unknown"`; `yes`: `"yes"`; \}\>; `reasoning`: `ZodBoolean`; `tools`: `ZodEnum`\<\{ `no`: `"no"`; `unknown`: `"unknown"`; `yes`: `"yes"`; \}\>; `usage`: `ZodBoolean`; `vision`: `ZodEnum`\<\{ `no`: `"no"`; `unknown`: `"unknown"`; `yes`: `"yes"`; \}\>; \}, `$strip`\>\>; \}, `$strip`\> = `probeModelResultSchema`

#### ai.testConnection

> `readonly` **ai.testConnection**: `object`

#### ai.testConnection.params

> `readonly` **params**: `ZodObject`\<\{ `connectionId`: `ZodString`; `draft`: `ZodOptional`\<`ZodObject`\<\{ `name`: `ZodString`; `secrets`: `ZodRecord`\<`ZodString`, `ZodNullable`\<`ZodString`\>\>; `settings`: `ZodRecord`\<`ZodString`, `ZodUnion`\<readonly \[`ZodString`, `ZodNumber`, `ZodBoolean`\]\>\>; \}, `$strip`\>\>; \}, `$strip`\> = `testConnectionParamsSchema`

#### ai.testConnection.result

> `readonly` **result**: `ZodObject`\<\{ `detail`: `ZodOptional`\<`ZodString`\>; `modelCount`: `ZodOptional`\<`ZodNumber`\>; `state`: `ZodEnum`\<\{ `auth`: `"auth"`; `incompatible`: `"incompatible"`; `ok`: `"ok"`; `unreachable`: `"unreachable"`; \}\>; \}, `$strip`\> = `testConnectionResultSchema`

#### host.oauth.authorize

> `readonly` **host.oauth.authorize**: `object`

#### host.oauth.authorize.params

> `readonly` **params**: `ZodObject`\<\{ `authorizeUrl`: `ZodString`; `clientId`: `ZodString`; `redirect`: `ZodLiteral`\<`"loopback"`\>; `scopes`: `ZodArray`\<`ZodString`\>; `tokenUrl`: `ZodString`; \}, `$strip`\> = `oauthAuthorizeParamsSchema`

#### host.oauth.authorize.result

> `readonly` **result**: `ZodNull`

#### host.secrets.get

> `readonly` **host.secrets.get**: `object`

#### host.secrets.get.params

> `readonly` **params**: `ZodObject`\<\{ `connectionId`: `ZodString`; `field`: `ZodString`; \}, `$strip`\> = `secretsGetParamsSchema`

#### host.secrets.get.result

> `readonly` **result**: `ZodObject`\<\{ `value`: `ZodNullable`\<`ZodString`\>; \}, `$strip`\> = `secretsGetResultSchema`

#### host.secrets.set

> `readonly` **host.secrets.set**: `object`

#### host.secrets.set.params

> `readonly` **params**: `ZodObject`\<\{ `connectionId`: `ZodString`; `field`: `ZodString`; `value`: `ZodNullable`\<`ZodString`\>; \}, `$strip`\> = `secretsSetParamsSchema`

#### host.secrets.set.result

> `readonly` **result**: `ZodNull`

### initialize

> `readonly` **initialize**: `object`

#### initialize.params

> `readonly` **params**: `ZodObject`\<\{ `connections`: `ZodArray`\<`ZodObject`\<\{ `id`: `ZodString`; `name`: `ZodString`; `secretsSet`: `ZodArray`\<`ZodString`\>; `settings`: `ZodRecord`\<`ZodString`, `ZodUnion`\<readonly \[`ZodString`, `ZodNumber`, `ZodBoolean`\]\>\>; \}, `$strip`\>\>; `families`: `ZodArray`\<`ZodString`\>; `locale`: `ZodString`; `product`: `ZodObject`\<\{ `api`: `ZodString`; `id`: `ZodString`; `version`: `ZodString`; \}, `$strip`\>; `protocol`: `ZodLiteral`\<`1`\>; `protocolVersion`: `ZodOptional`\<`ZodString`\>; `settings`: `ZodRecord`\<`ZodString`, `ZodUnknown`\>; \}, `$strip`\> = `initializeParamsSchema`

#### initialize.result

> `readonly` **result**: `ZodObject`\<\{ `extendedReasoningEffort`: `ZodOptional`\<`ZodBoolean`\>; `families`: `ZodArray`\<`ZodObject`\<\{ `family`: `ZodString`; `version`: `ZodNumber`; \}, `$strip`\>\>; `sandbox`: `ZodObject`\<\{ `permission`: `ZodBoolean`; \}, `$strip`\>; `sdkVersion`: `ZodString`; \}, `$strip`\> = `initializeResultSchema`

#### mockup.applyDesignSystem

> `readonly` **mockup.applyDesignSystem**: `object`

Stores a design system at the provider (since 1.0).

#### mockup.applyDesignSystem.params

> `readonly` **params**: `ZodObject`\<\{ `brief`: `ZodRecord`\<`ZodString`, `ZodUnknown`\>; `connectionId`: `ZodString`; `projectKey`: `ZodString`; \}, `$strip`\> = `mockupApplyDesignSystemParamsSchema`

#### mockup.applyDesignSystem.result

> `readonly` **result**: `ZodObject`\<\{ `detail`: `ZodOptional`\<`ZodString`\>; `reason`: `ZodOptional`\<`ZodString`\>; `ref`: `ZodNullable`\<`ZodString`\>; \}, `$strip`\> = `mockupRefResultSchema`

#### mockup.edit

> `readonly` **mockup.edit**: `object`

Edits an existing screen (since 1.0).

#### mockup.edit.params

> `readonly` **params**: `ZodObject`\<\{ `connectionId`: `ZodString`; `deadlineAt`: `ZodOptional`\<`ZodNumber`\>; `projectKey`: `ZodString`; `request`: `ZodObject`\<\{ `designSystemRef`: `ZodOptional`\<`ZodString`\>; `device`: `ZodOptional`\<`ZodEnum`\<\{ `AGNOSTIC`: `"AGNOSTIC"`; `DESKTOP`: `"DESKTOP"`; `MOBILE`: `"MOBILE"`; `TABLET`: `"TABLET"`; \}\>\>; `language`: `ZodEnum`\<\{ `en`: `"en"`; `fr`: `"fr"`; \}\>; `prompt`: `ZodString`; `reference`: `ZodOptional`\<`ZodUnion`\<readonly \[`ZodObject`\<\{ `remote`: ...; \}, `$strip`\>, `ZodObject`\<\{ `html`: ...; \}, `$strip`\>, `ZodObject`\<\{ `image`: ...; `mediaType`: ...; \}, `$strip`\>\]\>\>; `title`: `ZodOptional`\<`ZodString`\>; \}, `$strip`\>; `target`: `ZodUnion`\<readonly \[`ZodObject`\<\{ `remote`: `ZodRecord`\<`ZodString`, `ZodUnion`\<readonly \[..., ..., ..., ...\]\>\>; \}, `$strip`\>, `ZodObject`\<\{ `image`: `ZodCustom`\<`Uint8Array`\<`ArrayBufferLike`\>, `Uint8Array`\<`ArrayBufferLike`\>\>; `mediaType`: `ZodEnum`\<\{ `image/jpeg`: `"image/jpeg"`; `image/png`: `"image/png"`; \}\>; \}, `$strip`\>\]\>; \}, `$strip`\> = `mockupEditParamsSchema`

#### mockup.edit.result

> `readonly` **result**: `ZodDiscriminatedUnion`\<\[`ZodObject`\<\{ `files`: `ZodObject`\<\{ `designTokens`: `ZodOptional`\<`ZodRecord`\<`ZodString`, `ZodUnknown`\>\>; `device`: `ZodOptional`\<`ZodEnum`\<\{ `AGNOSTIC`: ...; `DESKTOP`: ...; `MOBILE`: ...; `TABLET`: ...; \}\>\>; `generatedBy`: `ZodOptional`\<`ZodString`\>; `height`: `ZodOptional`\<`ZodNumber`\>; `html`: `ZodOptional`\<`ZodString`\>; `image`: `ZodOptional`\<`ZodCustom`\<`Uint8Array`\<...\>, `Uint8Array`\<...\>\>\>; `imageMediaType`: `ZodOptional`\<`ZodEnum`\<\{ `image/jpeg`: ...; `image/png`: ...; \}\>\>; `kind`: `ZodEnum`\<\{ `html`: `"html"`; `image`: `"image"`; \}\>; `pixelRatio`: `ZodOptional`\<`ZodNumber`\>; `remote`: `ZodOptional`\<`ZodRecord`\<`ZodString`, `ZodUnion`\<...\>\>\>; `screenType`: `ZodOptional`\<`ZodString`\>; `theme`: `ZodOptional`\<`ZodRecord`\<`ZodString`, `ZodUnknown`\>\>; `width`: `ZodOptional`\<`ZodNumber`\>; \}, `$strip`\>; `providerNote`: `ZodOptional`\<`ZodString`\>; `recovered`: `ZodOptional`\<`ZodBoolean`\>; `status`: `ZodLiteral`\<`"delivered"`\>; \}, `$strip`\>, `ZodObject`\<\{ `detail`: `ZodOptional`\<`ZodString`\>; `status`: `ZodLiteral`\<`"empty"`\>; \}, `$strip`\>, `ZodObject`\<\{ `detail`: `ZodOptional`\<`ZodString`\>; `kind`: `ZodEnum`\<\{ `auth`: `"auth"`; `network`: `"network"`; `quota`: `"quota"`; `rejected`: `"rejected"`; `timeout`: `"timeout"`; `unavailable`: `"unavailable"`; `unreachable`: `"unreachable"`; \}\>; `status`: `ZodEnum`\<\{ `lost`: `"lost"`; `unavailable`: `"unavailable"`; \}\>; \}, `$strip`\>, `ZodObject`\<\{ `detail`: `ZodOptional`\<`ZodString`\>; `kind`: `ZodEnum`\<\{ `auth`: `"auth"`; `network`: `"network"`; `quota`: `"quota"`; `rejected`: `"rejected"`; `timeout`: `"timeout"`; `unavailable`: `"unavailable"`; `unreachable`: `"unreachable"`; \}\>; `refusal`: `ZodOptional`\<`ZodEnum`\<\{ `target_gone`: `"target_gone"`; `target_refused`: `"target_refused"`; \}\>\>; `status`: `ZodLiteral`\<`"failed"`\>; `uncertain`: `ZodOptional`\<`ZodBoolean`\>; \}, `$strip`\>\], `"status"`\> = `mockupOutcomeSchema`

#### mockup.extension

> `readonly` **mockup.extension**: `object`

Calls a provider-specific operation (since 1.1).

#### mockup.extension.params

> `readonly` **params**: `ZodObject`\<\{ `connectionId`: `ZodString`; `name`: `ZodString`; `payload`: `ZodRecord`\<`ZodString`, `ZodUnknown`\>; `projectKey`: `ZodString`; \}, `$strip`\> = `mockupExtensionParamsSchema`

#### mockup.extension.result

> `readonly` **result**: `ZodRecord`\<`ZodString`, `ZodUnknown`\> = `mockupExtensionResultSchema`

#### mockup.generate

> `readonly` **mockup.generate**: `object`

Generates a new screen (since 1.0).

#### mockup.generate.params

> `readonly` **params**: `ZodObject`\<\{ `connectionId`: `ZodString`; `deadlineAt`: `ZodOptional`\<`ZodNumber`\>; `projectKey`: `ZodString`; `request`: `ZodObject`\<\{ `designSystemRef`: `ZodOptional`\<`ZodString`\>; `device`: `ZodOptional`\<`ZodEnum`\<\{ `AGNOSTIC`: `"AGNOSTIC"`; `DESKTOP`: `"DESKTOP"`; `MOBILE`: `"MOBILE"`; `TABLET`: `"TABLET"`; \}\>\>; `language`: `ZodEnum`\<\{ `en`: `"en"`; `fr`: `"fr"`; \}\>; `prompt`: `ZodString`; `reference`: `ZodOptional`\<`ZodUnion`\<readonly \[`ZodObject`\<\{ `remote`: ...; \}, `$strip`\>, `ZodObject`\<\{ `html`: ...; \}, `$strip`\>, `ZodObject`\<\{ `image`: ...; `mediaType`: ...; \}, `$strip`\>\]\>\>; `title`: `ZodOptional`\<`ZodString`\>; \}, `$strip`\>; \}, `$strip`\> = `mockupGenerateParamsSchema`

#### mockup.generate.result

> `readonly` **result**: `ZodDiscriminatedUnion`\<\[`ZodObject`\<\{ `files`: `ZodObject`\<\{ `designTokens`: `ZodOptional`\<`ZodRecord`\<`ZodString`, `ZodUnknown`\>\>; `device`: `ZodOptional`\<`ZodEnum`\<\{ `AGNOSTIC`: ...; `DESKTOP`: ...; `MOBILE`: ...; `TABLET`: ...; \}\>\>; `generatedBy`: `ZodOptional`\<`ZodString`\>; `height`: `ZodOptional`\<`ZodNumber`\>; `html`: `ZodOptional`\<`ZodString`\>; `image`: `ZodOptional`\<`ZodCustom`\<`Uint8Array`\<...\>, `Uint8Array`\<...\>\>\>; `imageMediaType`: `ZodOptional`\<`ZodEnum`\<\{ `image/jpeg`: ...; `image/png`: ...; \}\>\>; `kind`: `ZodEnum`\<\{ `html`: `"html"`; `image`: `"image"`; \}\>; `pixelRatio`: `ZodOptional`\<`ZodNumber`\>; `remote`: `ZodOptional`\<`ZodRecord`\<`ZodString`, `ZodUnion`\<...\>\>\>; `screenType`: `ZodOptional`\<`ZodString`\>; `theme`: `ZodOptional`\<`ZodRecord`\<`ZodString`, `ZodUnknown`\>\>; `width`: `ZodOptional`\<`ZodNumber`\>; \}, `$strip`\>; `providerNote`: `ZodOptional`\<`ZodString`\>; `recovered`: `ZodOptional`\<`ZodBoolean`\>; `status`: `ZodLiteral`\<`"delivered"`\>; \}, `$strip`\>, `ZodObject`\<\{ `detail`: `ZodOptional`\<`ZodString`\>; `status`: `ZodLiteral`\<`"empty"`\>; \}, `$strip`\>, `ZodObject`\<\{ `detail`: `ZodOptional`\<`ZodString`\>; `kind`: `ZodEnum`\<\{ `auth`: `"auth"`; `network`: `"network"`; `quota`: `"quota"`; `rejected`: `"rejected"`; `timeout`: `"timeout"`; `unavailable`: `"unavailable"`; `unreachable`: `"unreachable"`; \}\>; `status`: `ZodEnum`\<\{ `lost`: `"lost"`; `unavailable`: `"unavailable"`; \}\>; \}, `$strip`\>, `ZodObject`\<\{ `detail`: `ZodOptional`\<`ZodString`\>; `kind`: `ZodEnum`\<\{ `auth`: `"auth"`; `network`: `"network"`; `quota`: `"quota"`; `rejected`: `"rejected"`; `timeout`: `"timeout"`; `unavailable`: `"unavailable"`; `unreachable`: `"unreachable"`; \}\>; `refusal`: `ZodOptional`\<`ZodEnum`\<\{ `target_gone`: `"target_gone"`; `target_refused`: `"target_refused"`; \}\>\>; `status`: `ZodLiteral`\<`"failed"`\>; `uncertain`: `ZodOptional`\<`ZodBoolean`\>; \}, `$strip`\>\], `"status"`\> = `mockupOutcomeSchema`

#### mockup.importImage

> `readonly` **mockup.importImage**: `object`

An image becomes a screen at the provider (since 1.1).

#### mockup.importImage.params

> `readonly` **params**: `ZodObject`\<\{ `connectionId`: `ZodString`; `image`: `ZodCustom`\<`Uint8Array`\<`ArrayBufferLike`\>, `Uint8Array`\<`ArrayBufferLike`\>\>; `mediaType`: `ZodEnum`\<\{ `image/jpeg`: `"image/jpeg"`; `image/png`: `"image/png"`; \}\>; `projectKey`: `ZodString`; `title`: `ZodString`; `turnId`: `ZodOptional`\<`ZodString`\>; \}, `$strip`\> = `mockupImportImageParamsSchema`

#### mockup.importImage.result

> `readonly` **result**: `ZodDiscriminatedUnion`\<\[`ZodObject`\<\{ `remote`: `ZodRecord`\<`ZodString`, `ZodUnion`\<readonly \[`ZodString`, `ZodNumber`, `ZodBoolean`, `ZodNull`\]\>\>; `status`: `ZodEnum`\<\{ `cached`: `"cached"`; `imported`: `"imported"`; \}\>; \}, `$strip`\>, `ZodObject`\<\{ `status`: `ZodLiteral`\<`"route-unavailable"`\>; \}, `$strip`\>, `ZodObject`\<\{ `failure`: `ZodObject`\<\{ `kind`: `ZodString`; `reason`: `ZodOptional`\<`ZodString`\>; `status`: `ZodOptional`\<`ZodNumber`\>; \}, `$strip`\>; `status`: `ZodLiteral`\<`"failed"`\>; \}, `$strip`\>\], `"status"`\> = `mockupImportImageResultSchema`

#### mockup.newRemoteProject

> `readonly` **mockup.newRemoteProject**: `object`

Creates a remote project at the provider (since 1.0).

#### mockup.newRemoteProject.params

> `readonly` **params**: `ZodObject`\<\{ `connectionId`: `ZodString`; `projectKey`: `ZodString`; `title`: `ZodOptional`\<`ZodString`\>; \}, `$strip`\> = `mockupNewRemoteProjectParamsSchema`

#### mockup.newRemoteProject.result

> `readonly` **result**: `ZodObject`\<\{ `detail`: `ZodOptional`\<`ZodString`\>; `reason`: `ZodOptional`\<`ZodString`\>; `ref`: `ZodNullable`\<`ZodString`\>; \}, `$strip`\> = `mockupRefResultSchema`

#### mockup.openTurn

> `readonly` **mockup.openTurn**: `object`

The provider opens a host turn (since 1.1).

#### mockup.openTurn.params

> `readonly` **params**: `ZodObject`\<\{ `announce`: `ZodBoolean`; `connectionId`: `ZodString`; `language`: `ZodEnum`\<\{ `en`: `"en"`; `fr`: `"fr"`; \}\>; `mockups`: `ZodArray`\<`ZodObject`\<\{ `createdAt`: `ZodOptional`\<`ZodString`\>; `rejected`: `ZodOptional`\<`ZodBoolean`\>; `remote`: `ZodRecord`\<`ZodString`, `ZodUnion`\<readonly \[`ZodString`, `ZodNumber`, `ZodBoolean`, `ZodNull`\]\>\>; \}, `$strip`\>\>; `priorState`: `ZodOptional`\<`ZodString`\>; `projectKey`: `ZodString`; `projectTitle`: `ZodOptional`\<`ZodString`\>; \}, `$strip`\> = `mockupOpenTurnParamsSchema`

#### mockup.openTurn.result

> `readonly` **result**: `ZodDiscriminatedUnion`\<\[`ZodObject`\<\{ `account`: `ZodOptional`\<`ZodString`\>; `accountChanged`: `ZodOptional`\<`ZodBoolean`\>; `designSystemRef`: `ZodOptional`\<`ZodString`\>; `fallbackMinMs`: `ZodOptional`\<`ZodNumber`\>; `importAvailable`: `ZodOptional`\<`ZodBoolean`\>; `noRetryText`: `ZodOptional`\<`ZodString`\>; `notes`: `ZodOptional`\<`ZodArray`\<`ZodObject`\<\{ `detail`: `ZodOptional`\<...\>; `screenName`: `ZodString`; \}, `$strip`\>\>\>; `notices`: `ZodOptional`\<`ZodString`\>; `scope`: `ZodOptional`\<`ZodObject`\<\{ `accounts`: `ZodArray`\<`ZodString`\>; `project`: `ZodString`; \}, `$strip`\>\>; `status`: `ZodLiteral`\<`"ready"`\>; `turnId`: `ZodOptional`\<`ZodString`\>; `waitingText`: `ZodOptional`\<`ZodString`\>; \}, `$strip`\>, `ZodObject`\<\{ `announce`: `ZodOptional`\<`ZodBoolean`\>; `reason`: `ZodEnum`\<\{ `no_remote_project`: `"no_remote_project"`; `not_configured`: `"not_configured"`; `unreachable`: `"unreachable"`; \}\>; `report`: `ZodOptional`\<`ZodEnum`\<\{ `failed`: `"failed"`; `skipped`: `"skipped"`; \}\>\>; `reportDetail`: `ZodOptional`\<`ZodString`\>; `status`: `ZodLiteral`\<`"refused"`\>; `style`: `ZodOptional`\<`ZodEnum`\<\{ `emphasis`: `"emphasis"`; `warning`: `"warning"`; \}\>\>; `text`: `ZodString`; \}, `$strip`\>\], `"status"`\> = `mockupOpenTurnResultSchema`

#### mockup.recover

> `readonly` **mockup.recover**: `object`

Reads a screen back from the provider (since 1.0).

#### mockup.recover.params

> `readonly` **params**: `ZodObject`\<\{ `connectionId`: `ZodString`; `projectKey`: `ZodString`; `remote`: `ZodRecord`\<`ZodString`, `ZodUnion`\<readonly \[`ZodString`, `ZodNumber`, `ZodBoolean`, `ZodNull`\]\>\>; \}, `$strip`\> = `mockupRecoverParamsSchema`

#### mockup.recover.result

> `readonly` **result**: `ZodDiscriminatedUnion`\<\[`ZodObject`\<\{ `files`: `ZodObject`\<\{ `designTokens`: `ZodOptional`\<`ZodRecord`\<`ZodString`, `ZodUnknown`\>\>; `device`: `ZodOptional`\<`ZodEnum`\<\{ `AGNOSTIC`: ...; `DESKTOP`: ...; `MOBILE`: ...; `TABLET`: ...; \}\>\>; `generatedBy`: `ZodOptional`\<`ZodString`\>; `height`: `ZodOptional`\<`ZodNumber`\>; `html`: `ZodOptional`\<`ZodString`\>; `image`: `ZodOptional`\<`ZodCustom`\<`Uint8Array`\<...\>, `Uint8Array`\<...\>\>\>; `imageMediaType`: `ZodOptional`\<`ZodEnum`\<\{ `image/jpeg`: ...; `image/png`: ...; \}\>\>; `kind`: `ZodEnum`\<\{ `html`: `"html"`; `image`: `"image"`; \}\>; `pixelRatio`: `ZodOptional`\<`ZodNumber`\>; `remote`: `ZodOptional`\<`ZodRecord`\<`ZodString`, `ZodUnion`\<...\>\>\>; `screenType`: `ZodOptional`\<`ZodString`\>; `theme`: `ZodOptional`\<`ZodRecord`\<`ZodString`, `ZodUnknown`\>\>; `width`: `ZodOptional`\<`ZodNumber`\>; \}, `$strip`\>; `htmlNote`: `ZodOptional`\<`ZodString`\>; `providerNote`: `ZodOptional`\<`ZodString`\>; `status`: `ZodLiteral`\<`"delivered"`\>; \}, `$strip`\>, `ZodObject`\<\{ `detail`: `ZodOptional`\<`ZodString`\>; `kind`: `ZodEnum`\<\{ `auth`: `"auth"`; `network`: `"network"`; `quota`: `"quota"`; `rejected`: `"rejected"`; `timeout`: `"timeout"`; `unavailable`: `"unavailable"`; `unreachable`: `"unreachable"`; \}\>; `reason`: `ZodOptional`\<`ZodString`\>; `refusal`: `ZodOptional`\<`ZodEnum`\<\{ `target_gone`: `"target_gone"`; `target_refused`: `"target_refused"`; \}\>\>; `status`: `ZodLiteral`\<`"failed"`\>; \}, `$strip`\>\], `"status"`\> = `mockupRecoverResultSchema`

#### mockup.testConnection

> `readonly` **mockup.testConnection**: `object`

Tests the connection without any paid call (since 1.1).

#### mockup.testConnection.params

> `readonly` **params**: `ZodObject`\<\{ `connectionId`: `ZodString`; \}, `$strip`\> = `mockupTestConnectionParamsSchema`

#### mockup.testConnection.result

> `readonly` **result**: `ZodObject`\<\{ `detail`: `ZodOptional`\<`ZodString`\>; `state`: `ZodEnum`\<\{ `auth`: `"auth"`; `incompatible`: `"incompatible"`; `ok`: `"ok"`; `unreachable`: `"unreachable"`; \}\>; \}, `$strip`\> = `mockupTestConnectionResultSchema`

### shutdown

> `readonly` **shutdown**: `object`

#### shutdown.params

> `readonly` **params**: `ZodUndefined`

#### shutdown.result

> `readonly` **result**: `ZodNull`
