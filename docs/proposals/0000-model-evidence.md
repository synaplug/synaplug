# 0000: Partial model evidence and adapter support

| Field          | Value                                                      |
| -------------- | ---------------------------------------------------------- |
| Number         | 0000 (assigned by a maintainer)                            |
| Status         | Draft                                                      |
| Authors        | @aergalant                                                 |
| Discussion     | [Issue 11](https://github.com/synaplug/synaplug/issues/11) |
| Compatibility  | Compatible                                                 |
| Target version | 1.2.0                                                      |
| Implementation | None                                                       |

## Summary

Allow a connector to report individual facts about a provider model separately from features the adapter can carry. Hosts can distinguish unknown values from explicit refusals.

## Motivation

A catalogue may list a model ID and image input without any token limits. The text adapter may be unable to carry images. The 1.1 positive integer fields and booleans alone cannot express this distinction. Field sources already identify defaults for some fields.

## Specification

Add only an optional `evidence` member to `modelEntrySchema` in the result of `ai.listModels`. Leave `ai.chat`, probes, manifests, feeds, notifications and existing required fields unchanged. The following schemas use Zod 4.

```ts
const source = z.enum(CAPABILITY_SOURCES);
const flag = z.object({ value: z.boolean(), source });
const limit = z.object({ value: z.number().int().positive(), source });
const modelEvidenceSchema = z.object({
  native: z.object({
    contextWindow: limit.optional(),
    maxOutput: limit.optional(),
    vision: flag.optional(),
    tools: flag.optional(),
    forcedToolChoice: flag.optional(),
    reasoning: flag.optional(),
    reasoningEffort: flag.optional(),
    temperature: flag.optional(),
    promptCache: flag.optional(),
    streaming: flag.optional(),
  }),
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
// In modelEntrySchema
// evidence: modelEvidenceSchema.optional(),
```

Both objects are required when evidence is present. Every missing member means unknown. Limits count tokens from 1 through Number.MAX_SAFE_INTEGER. Native refers to this exact model on this endpoint. Each supplied fact carries its source. A default is an estimate and gives no positive evidence. Adapter describes forwarding support or a transport ceiling for this connection. False is an explicit negative. Reasoning denotes reasoning support, reasoningEffort denotes adjustable effort. Temperature denotes adjustable sampling temperature. Other fields have the meanings of modelCapabilitiesSchema.

Hosts record observation time on receipt. When evidence is present, never fill missing native fields from the legacy projection. A negative in either layer rules out that feature. Both layers must affirm support before an optional feature can be treated as verified. Use the tighter known ceiling and keep missing limits unknown. Local policy may further restrict use. Never promote an adapter limit to a model fact.

Absent evidence preserves the 1.1 interpretation. Keep existing sources and extraSources. Mark fallback fields as default where supported. Continue providing the required 1.1 capabilities for old hosts, using conservative operational limits and existing unknown tool states. Do not send a model if the connector cannot provide a usable legacy projection.

No new errors. Malformed results use the existing invalid result handling for ai.listModels.

## Compatibility

A 1.1 host strips the optional object while validating a new result. A new host accepts an old result without evidence. The closed sources key set remains frozen. No change to a manifest or feed. A minor API increment is sufficient. Test both directions, omitted facts, explicit negatives, invalid sources and zero limits.

## Security considerations

Evidence grants no filesystem, network or tool rights. It carries no credentials or provider payload. Hosts must enforce their own limits and authorisation even if the connector overstates support.

## Alternatives

Doing nothing keeps false precision. Nullable required fields break old peers. Overloading extraSources cannot carry separate native and adapter values.

## Unresolved questions

Should a future major version remove the mandatory legacy projection? Should probe results gain the same representation in a separate proposal?

## Decision

Pending maintainer review.
