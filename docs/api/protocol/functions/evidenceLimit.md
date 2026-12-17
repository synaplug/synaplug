[@synaplug/protocol](../../README.md) / [@synaplug/protocol](../README.md) / evidenceLimit

# Function: evidenceLimit()

> **evidenceLimit**(`__namedParameters`, `limit`): `object`

Protocol 1.2: a limit of the model, absent when unknown, and the ceiling to
apply: the smallest known value. A ceiling of the connector is never a fact
about the model.

## Parameters

### \_\_namedParameters

#### adapter

\{ `contextWindow?`: `number`; `forcedToolChoice?`: `boolean`; `maxOutput?`: `number`; `promptCache?`: `boolean`; `reasoning?`: `boolean`; `reasoningEffort?`: `boolean`; `streaming?`: `boolean`; `temperature?`: `boolean`; `tools?`: `boolean`; `vision?`: `boolean`; \}

What the connector can carry on this connection: a ceiling, or whether it forwards the feature.

#### adapter.contextWindow?

`number` = `...`

#### adapter.forcedToolChoice?

`boolean` = `...`

#### adapter.maxOutput?

`number` = `...`

#### adapter.promptCache?

`boolean` = `...`

#### adapter.reasoning?

`boolean` = `...`

#### adapter.reasoningEffort?

`boolean` = `...`

#### adapter.streaming?

`boolean` = `...`

#### adapter.temperature?

`boolean` = `...`

#### adapter.tools?

`boolean` = `...`

#### adapter.vision?

`boolean` = `...`

#### native

\{ `contextWindow?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `number`; \}; `forcedToolChoice?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \}; `maxOutput?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `number`; \}; `promptCache?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \}; `reasoning?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \}; `reasoningEffort?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \}; `streaming?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \}; `temperature?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \}; `tools?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \}; `vision?`: \{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \}; \}

Facts about this exact model on this endpoint, each with its origin. Limits count tokens.

#### native.contextWindow?

\{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `number`; \} = `...`

#### native.contextWindow.source

`"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### native.contextWindow.value

`number` = `...`

#### native.forcedToolChoice?

\{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \} = `...`

#### native.forcedToolChoice.source

`"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### native.forcedToolChoice.value

`boolean` = `...`

#### native.maxOutput?

\{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `number`; \} = `...`

#### native.maxOutput.source

`"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### native.maxOutput.value

`number` = `...`

#### native.promptCache?

\{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \} = `...`

#### native.promptCache.source

`"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### native.promptCache.value

`boolean` = `...`

#### native.reasoning?

\{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \} = `...`

#### native.reasoning.source

`"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### native.reasoning.value

`boolean` = `...`

#### native.reasoningEffort?

\{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \} = `...`

#### native.reasoningEffort.source

`"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### native.reasoningEffort.value

`boolean` = `...`

#### native.streaming?

\{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \} = `...`

#### native.streaming.source

`"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### native.streaming.value

`boolean` = `...`

#### native.temperature?

\{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \} = `...`

#### native.temperature.source

`"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### native.temperature.value

`boolean` = `...`

#### native.tools?

\{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \} = `...`

#### native.tools.source

`"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### native.tools.value

`boolean` = `...`

#### native.vision?

\{ `source`: `"declared"` \| `"detected"` \| `"manual"`; `value`: `boolean`; \} = `...`

#### native.vision.source

`"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### native.vision.value

`boolean` = `...`

### limit

`"contextWindow"` \| `"maxOutput"`

## Returns

`object`

### ceiling?

> `optional` **ceiling?**: `number`

### model?

> `optional` **model?**: `number`
