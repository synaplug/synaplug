# 0001: Negotiate reasoning effort identifiers

| Field          | Value                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------- |
| Number         | 0001                                                                                                    |
| Status         | Implemented                                                                                             |
| Authors        | Synaplug contributors                                                                                   |
| Discussion     | [Issue 15](https://github.com/synaplug/synaplug/issues/15)                                              |
| Compatibility  | Compatible                                                                                              |
| Target version | 1.2.0                                                                                                   |
| Implementation | [Pull request 21](https://github.com/synaplug/synaplug/pull/21), released in `@synaplug/protocol` 1.2.0 |

## Summary

Let a connector advertise the exact reasoning effort levels it forwards for a model. Add a negotiated request for explicitly selecting one of those levels.

## Motivation

Protocol 1.1 recognises low, medium and high. A model can offer a fourth level with different behaviour. Mapping that level to high changes the request. A new optional member inside the existing chat request would also be unsafe. An older connector could strip it and run with its default.

## Specification

Add these fields to the result of initialize and to each entry of the result of ai.listModels.

| Schema                 | Optional member         | Type                                             |
| ---------------------- | ----------------------- | ------------------------------------------------ |
| initializeResultSchema | extendedReasoningEffort | boolean                                          |
| modelEntrySchema       | reasoningEffortLevels   | array of distinct effort identifiers, at most 32 |

An effort identifier is a string of 1 to 48 characters matching `^[A-Za-z0-9][A-Za-z0-9_-]*$`. It is the provider's own identifier, unchanged. It is opaque and case sensitive: `high` and `High` are two identifiers. A connector does not list a level that this pattern cannot express. An absent list means unknown. An empty list means no explicit level. A non-empty list describes this model and connection. It does not record verification by the host. A connector may include the three legacy identifiers. The legacy capability flag still describes the legacy request field.

The [model evidence proposal](https://github.com/synaplug/synaplug/pull/13) would let a connector state whether effort is adjustable. reasoningEffortLevels names the levels. If both are present and the evidence says that effort is not adjustable, the evidence wins and the host sends no explicit level.

The levels of a list are distinct. The generated JSON Schema does not express this rule, so each peer checks it. One invalid identifier, a duplicate or a 33rd level makes the whole result of ai.listModels invalid. Each peer then treats it like any other result that fails its schema.

Add ai.chatWithEffort to the request table for the ai.chat family. Use the same params as ai.chat except that the nested request requires reasoningEffort with the identifier schema above. Use the same result, delta, cancellation and progress shapes. An ai.delta notification may cite a request of either method. Leave ai.chat unchanged.

The host first observes extendedReasoningEffort equal to true in the current session. In that same session it obtains the model list of the connection. A list kept from an earlier session does not count. It sends ai.chatWithEffort only for a level that the latest list gives for that model and connection. A connections.changed notification makes every earlier list stale for both peers, whichever connections it carries. The host then lists again before it sends an explicit level.

A connector advertises true only when it implements that method. It checks the level against its own current list for that model and connection, and obtains that list if it has none. Before starting inference it rejects absent, malformed, or unlisted levels with INVALID_PARAMS. It forwards the exact identifier or returns its existing provider failure. A connector must never substitute another setting.

The connector also compares the requested level with the one the provider reports, when it reports one. If they differ, the call fails, even after fragments were sent. The connector never returns such an answer as a success. If the provider reports no level, the call succeeds and the host must not present the level as confirmed.

If the host requests omission it uses ai.chat without reasoningEffort. Use legacy ai.chat for explicit legacy levels only where already supported. When a list contains low, medium or high, either method can carry that level and the host chooses. Only ai.chatWithEffort gives the guarantees above. If an extended method returns METHOD_NOT_FOUND, fails, or becomes unavailable, surface the refusal. Do not retry with ai.chat or with another level.

| Situation                                    | Error of ai.chatWithEffort                                                                    |
| -------------------------------------------- | --------------------------------------------------------------------------------------------- |
| The level is absent, malformed or not listed | INVALID_PARAMS, before any inference                                                          |
| The connector does not implement the method  | METHOD_NOT_FOUND, before any inference                                                        |
| The provider refuses the level               | PROVIDER_ERROR, as for ai.chat                                                                |
| The provider reports another level           | PROVIDER_ERROR with `kind: "INVALID_REQUEST"` and `providerCode: "reasoning_effort_mismatch"` |

## Compatibility

Older hosts ignore the optional discovery and initialization members and keep using ai.chat. New hosts can call legacy methods on older connectors. They never dispatch an extended request without the explicit advertisement. Accidental calls to an unknown method receive METHOD_NOT_FOUND without inference. No changes to manifests, feeds, or existing enum values. Increment the minor protocol API version and test both directions.

A [standalone prototype](https://github.com/synaplug/synaplug/pull/19) tests the published host 0.1.0, SDK 0.3.0 and protocol 1.1.0 against peers that follow this proposal, in both directions. Its README gives the results and what they do not cover.

## Security considerations

An advertisement grants no tools, permissions or quota. Effort may change compute consumption. Require host policy and explicit selection before dispatch. Validate bounded identifiers and list length on both sides. A level that differs from the request is found only after the provider has run, so a call that fails for this reason may still be billed.

## Alternatives

Expanding the legacy enum breaks old peers. An optional parameter in the old method risks silent omission. Keeping three levels limits configuration but remains a safe fallback for old installations.

An optional member of the result could carry the level the provider applied. Each host would then have to decide what a different level means. Failing in the connector gives one rule to every host, and a later proposal can still add the member.

## Unresolved questions

None.

## Decision

Accepted on 2026-12-17 by @aergalant, for the maintainers.

Reasons:

- A host cannot ask for a level other than low, medium or high today. Replacing it by one of them changes the request without saying so.
- The change is a compatible addition: one new method and two optional members. Existing messages, behavior and guarantees stay the same, so the review period of compatible additions applies.
- The interoperability tests pass with the published peers, in both directions, on Node.js 22, 24 and 26. The results are in the [prototype](https://github.com/synaplug/synaplug/blob/4ce2dcbd1a9a0603d280c46a456d53d61d4fdc1d/prototypes/reasoning-effort/README.md).

Answers to the questions that were open:

- The method is named ai.chatWithEffort.
- The target version is 1.2.0. The model evidence proposal has the same target. If the two are not ready together, the later one takes the next minor version.
- The specification says which one wins when the model evidence and the list of levels disagree. The prototype does not test this rule. It must be tested by the implementation that brings the second of the two.
