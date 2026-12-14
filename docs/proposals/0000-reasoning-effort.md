# 0000: Negotiate reasoning effort identifiers

| Field          | Value                                                               |
| -------------- | ------------------------------------------------------------------- |
| Number         | 0000 (assigned by a maintainer)                                     |
| Status         | Draft                                                               |
| Authors        | Synaplug contributors                                               |
| Discussion     | [Issue 15](https://github.com/synaplug/synaplug/issues/15)          |
| Compatibility  | Compatible                                                          |
| Target version | First minor protocol API release after 1.1 containing this proposal |
| Implementation | None                                                                |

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

An effort identifier is a string of 1 to 48 characters matching `^[a-z0-9][a-z0-9_-]*$`. It is opaque and case sensitive. An absent list means unknown. An empty list means no explicit level. A non-empty list describes this model and connection. It does not record verification by the host. A connector may include the three legacy identifiers. The legacy capability flag still describes the legacy request field.

Add ai.chatWithEffort to the request table for the ai.chat family. Use the same params as ai.chat except that the nested request requires reasoningEffort with the identifier schema above. Use the same result, delta, cancellation and progress shapes. Leave ai.chat unchanged.

The host first observes extendedReasoningEffort equal to true in the current session and obtains a matching model entry for that connection. It sends ai.chatWithEffort only for a level listed in that entry. A connector advertises true only when it implements that method. Before starting inference it rejects absent, malformed, or unlisted levels with INVALID_PARAMS. It forwards the exact identifier or returns its existing provider failure. A connector must never substitute another setting.

If the host requests omission it uses ai.chat without reasoningEffort. Use legacy ai.chat for explicit legacy levels only where already supported. If an extended method returns METHOD_NOT_FOUND, fails, or becomes unavailable, surface the refusal. Do not retry with ai.chat or with another level.

## Compatibility

Older hosts ignore the optional discovery and initialization members and keep using ai.chat. New hosts can call legacy methods on older connectors. They never dispatch an extended request without the explicit advertisement. Accidental calls to an unknown method receive METHOD_NOT_FOUND without inference. No changes to manifests, feeds, or existing enum values. Increment the minor protocol API version and test both directions.

## Security considerations

An advertisement grants no tools, permissions or quota. Effort may change compute consumption. Require host policy and explicit selection before dispatch. Validate bounded identifiers and list length on both sides.

## Alternatives

Expanding the legacy enum breaks old peers. An optional parameter in the old method risks silent omission. Keeping three levels limits configuration but remains a safe fallback for old installations.

## Unresolved questions

Confirm the method name and target version with the maintainers. Coordinate discovery fields with the partial model evidence proposal so their meanings stay distinct.

## Decision

Pending maintainer review.
