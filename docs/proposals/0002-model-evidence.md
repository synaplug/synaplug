# 0002: Partial model evidence and adapter support

| Field          | Value                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------- |
| Number         | 0002                                                                                                    |
| Status         | Implemented                                                                                             |
| Authors        | @aergalant                                                                                              |
| Discussion     | [Issue 11](https://github.com/synaplug/synaplug/issues/11)                                              |
| Compatibility  | Compatible                                                                                              |
| Target version | 1.2.0                                                                                                   |
| Implementation | [Pull request 21](https://github.com/synaplug/synaplug/pull/21), released in `@synaplug/protocol` 1.2.0 |

## Summary

Allow a connector to report individual facts about a provider model separately from features the adapter can carry. Hosts can distinguish unknown values from explicit refusals.

## Motivation

A catalogue may list a model ID and image input without any token limits. The text adapter may be unable to carry images. The 1.1 positive integer fields and booleans alone cannot express this distinction. Field sources already identify defaults for some fields.

## Specification

Add only an optional `evidence` member to `modelEntrySchema` in the result of `ai.listModels`. Leave `ai.chat`, probes, manifests, feeds, notifications and existing required fields unchanged. The following schemas use Zod 4.

```ts
const source = z.enum(['declared', 'detected', 'manual']);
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

Both objects are required when evidence is present. Every missing member means unknown. Limits count tokens from 1 through Number.MAX_SAFE_INTEGER. Native refers to this exact model on this endpoint. Each supplied fact carries its source. An estimate is not a fact: the source `default` is refused here, and a connector that does not know leaves the member out. Adapter describes forwarding support or a transport ceiling for this connection. False is an explicit negative. Reasoning denotes reasoning support, reasoningEffort denotes adjustable effort. Temperature denotes adjustable sampling temperature. Other fields have the meanings of modelCapabilitiesSchema.

Hosts record observation time on receipt. When evidence is present, never fill missing native fields from the legacy projection. A negative in either layer rules out that feature. Both layers must affirm support before an optional feature can be treated as verified. In every other case it is unknown. Local policy may further restrict use.

Evidence is what the connector knows. A host may also hold its own findings about the same model and connection: a probe, a test or a manual correction. As with the 1.1 capabilities, a finding takes the place of the native fact or fills in a missing one. A success observed through this connector also affirms a missing adapter member. A finding never overrides an adapter member that is false. In the result of `ai.probeModel`, only `observed` gives findings: its `capabilities` are a legacy projection. The host keeps its findings apart from the evidence it received.

A limit answers two questions. The ceiling to apply is the smallest known value of the two layers. The limit of the model is the native value only, and stays unknown without it. Never promote an adapter limit to a model fact.

The members `text`, `imageGeneration`, `pricing` and `costPerCall` of the capabilities have no counterpart in the evidence. They keep their 1.1 interpretation when evidence is present.

Absent evidence preserves the 1.1 interpretation. Keep existing sources and extraSources. Mark fallback fields as default where supported. Continue providing the required 1.1 capabilities for old hosts, using conservative operational limits and existing unknown tool states. Do not send a model if the connector cannot provide a usable legacy projection.

The legacy projection must deny what the evidence denies, so that an older host is never told more than a new one. A denied feature is `false` or `no` there. For a denied `reasoningEffort` the projection gives `false`, because its absence means yes for a model that reasons. A legacy limit is never above the ceiling of the evidence. The schemas do not check these rules.

`ai.chat` is unchanged, for both peers. Its `capabilities` need a number for each limit. A host that reads evidence and does not know a limit sends the legacy value with the source `default`, or leaves `capabilities` out. Both are valid in 1.1, and this proposal adds no rule for the connector that receives them.

[Proposal 0001](0001-reasoning-effort.md) adds `reasoningEffortLevels` to the same entry. A `reasoningEffort` of false in either layer wins over that list: the host sends no explicit level, and the connector rejects one with `INVALID_PARAMS`. Evidence that does not mention `reasoningEffort` is not a denial, and the list applies. Both peers read the evidence as the connector gave it: a finding of the host does not change this rule.

No new errors. Malformed results use the existing invalid result handling for ai.listModels. One malformed fact makes the whole result invalid.

## Compatibility

A 1.1 host strips the optional object while validating a new result. A new host accepts an old result without evidence. The closed sources key set remains frozen. No change to a manifest or feed. A minor API increment is sufficient. Test both directions, omitted facts, explicit negatives, invalid sources and zero limits.

A later version can add a member to either layer: an older peer drops it. It cannot add a source, because the list of sources is closed and an older peer would refuse the whole result.

A [standalone prototype](https://github.com/synaplug/synaplug/pull/20) tests the published host 0.1.0, SDK 0.3.0 and protocol 1.1.0 against peers that follow this proposal and proposal 0001, in both directions. Its README gives the results and what they do not cover.

## Security considerations

Evidence grants no filesystem, network or tool rights. It carries no credentials or provider payload. Hosts must enforce their own limits and authorisation even if the connector overstates support.

## Alternatives

Doing nothing keeps false precision. Nullable required fields break old peers. Overloading extraSources cannot carry separate native and adapter values. Accepting the source `default` in the evidence would give two ways to say unknown, and no clear meaning to a negative estimate.

## Unresolved questions

None for this change. Two subjects are left to later proposals: removing the mandatory legacy projection in a major version, and giving probe results the same representation.

## Decision

Accepted on 2026-12-17 by @aergalant, for the maintainers.

Reasons:

- A 1.1 entry cannot separate what a model does from what its connector carries. It also needs a number for a limit that nobody knows.
- The change is a compatible addition: one optional member in a model entry. Existing messages, behavior and guarantees stay the same, so the review period of compatible additions applies.
- The interoperability tests pass with the published peers, in both directions, on Node.js 22, 24 and 26. The results are in the README of the [prototype](https://github.com/synaplug/synaplug/pull/20).

The target version is 1.2.0, the same as [proposal 0001](0001-reasoning-effort.md). The prototype applies both and tests the rule that links them: evidence that denies adjustable effort wins over the list of levels.
