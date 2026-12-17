[@synaplug/protocol](../../README.md) / [@synaplug/protocol](../README.md) / evidenceWithFindings

# Function: evidenceWithFindings()

> **evidenceWithFindings**(`__namedParameters`, `findings`, `source`): `object`

Protocol 1.2: the evidence with the findings of the host, such as the
`observed` verdicts of a probe. A finding replaces the fact about the model. A
success also affirms an adapter member that is missing, never one that is
`false`. The evidence received is not changed.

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

### findings

`Partial`\<`Record`\<[`EvidenceFeature`](../type-aliases/EvidenceFeature.md), `"yes"` \| `"no"` \| `"unknown"`\>\>

### source

`"detected"` \| `"manual"`

## Returns

### adapter

> **adapter**: `object`

What the connector can carry on this connection: a ceiling, or whether it forwards the feature.

#### adapter.contextWindow?

> `optional` **contextWindow?**: `number`

#### adapter.forcedToolChoice?

> `optional` **forcedToolChoice?**: `boolean`

#### adapter.maxOutput?

> `optional` **maxOutput?**: `number`

#### adapter.promptCache?

> `optional` **promptCache?**: `boolean`

#### adapter.reasoning?

> `optional` **reasoning?**: `boolean`

#### adapter.reasoningEffort?

> `optional` **reasoningEffort?**: `boolean`

#### adapter.streaming?

> `optional` **streaming?**: `boolean`

#### adapter.temperature?

> `optional` **temperature?**: `boolean`

#### adapter.tools?

> `optional` **tools?**: `boolean`

#### adapter.vision?

> `optional` **vision?**: `boolean`

### native

> **native**: `object`

Facts about this exact model on this endpoint, each with its origin. Limits count tokens.

#### native.contextWindow?

> `optional` **contextWindow?**: `object`

#### native.contextWindow.source

> **source**: `"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### native.contextWindow.value

> **value**: `number`

#### native.forcedToolChoice?

> `optional` **forcedToolChoice?**: `object`

#### native.forcedToolChoice.source

> **source**: `"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### native.forcedToolChoice.value

> **value**: `boolean`

#### native.maxOutput?

> `optional` **maxOutput?**: `object`

#### native.maxOutput.source

> **source**: `"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### native.maxOutput.value

> **value**: `number`

#### native.promptCache?

> `optional` **promptCache?**: `object`

#### native.promptCache.source

> **source**: `"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### native.promptCache.value

> **value**: `boolean`

#### native.reasoning?

> `optional` **reasoning?**: `object`

#### native.reasoning.source

> **source**: `"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### native.reasoning.value

> **value**: `boolean`

#### native.reasoningEffort?

> `optional` **reasoningEffort?**: `object`

#### native.reasoningEffort.source

> **source**: `"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### native.reasoningEffort.value

> **value**: `boolean`

#### native.streaming?

> `optional` **streaming?**: `object`

#### native.streaming.source

> **source**: `"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### native.streaming.value

> **value**: `boolean`

#### native.temperature?

> `optional` **temperature?**: `object`

#### native.temperature.source

> **source**: `"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### native.temperature.value

> **value**: `boolean`

#### native.tools?

> `optional` **tools?**: `object`

#### native.tools.source

> **source**: `"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### native.tools.value

> **value**: `boolean`

#### native.vision?

> `optional` **vision?**: `object`

#### native.vision.source

> **source**: `"declared"` \| `"detected"` \| `"manual"` = `evidenceSource`

#### native.vision.value

> **value**: `boolean`
