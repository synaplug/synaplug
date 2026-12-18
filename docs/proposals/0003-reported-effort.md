# 0003: Report the reasoning effort the provider applied

| Field          | Value                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------- |
| Number         | 0003                                                                                                    |
| Status         | Implemented                                                                                             |
| Authors        | @aergalant                                                                                              |
| Discussion     | [Pull request 21](https://github.com/synaplug/synaplug/pull/21)                                         |
| Compatibility  | Compatible                                                                                              |
| Target version | 1.2.0                                                                                                   |
| Implementation | [Pull request 21](https://github.com/synaplug/synaplug/pull/21), released in `@synaplug/protocol` 1.2.0 |

## Summary

Add an optional member to the result of ai.chatWithEffort: the level the provider reported having applied. A host can then tell a confirmed level from one the provider did not report. This completes [proposal 0001](0001-reasoning-effort.md).

## Motivation

Under proposal 0001, a connector fails when the provider reports another level, and succeeds when the provider reports none. The result is then the same whether the provider confirmed the level or said nothing about it. A host must therefore never present a level as confirmed, even when the provider confirmed it.

A trial with two existing connectors showed the need. One provider reports the level it applied. The application that hosts these connectors records the reported level, and qualifies a level only when the provider confirmed it. With proposal 0001 alone it cannot do either.

## Specification

Give ai.chatWithEffort a result schema of its own, `chatWithEffortResultSchema`: the one of ai.chat, with one optional member.

```ts
export const chatWithEffortResultSchema = chatResultSchema.extend({
  /** The level the provider reported having applied. Absent: the provider reported none. */
  reportedReasoningEffort: effortIdentifierSchema.optional(),
});
```

The connector gives `reportedReasoningEffort` only when the provider reported the level it applied, and only that level, unchanged. It never fills it in from the request. When the reported level differs from the requested one, the call still fails as proposal 0001 says, so a member that is present always equals the request.

The host presents the level as confirmed only when `reportedReasoningEffort` equals the requested level. When the member is absent, the level is not confirmed. When it differs from the request, the connector broke the rule above: the host treats the result as a failure and does not retry.

ai.chat is unchanged.

## Compatibility

ai.chatWithEffort is new in protocol 1.2, which is not released. No peer that predates the member serves or calls the method. A 1.2 peer without the member gives or reads a result in which the level is not confirmed, which is the meaning of proposal 0001 alone. No change to manifests, feeds, or other messages.

The [implementation](https://github.com/synaplug/synaplug/pull/21) tests the member with the host, the SDK and two existing connectors.

## Security considerations

The member grants nothing. A connector that reports a level the provider did not report misleads the host about a setting that may change cost. The host does not use the member to grant anything, only to record and present a level.

## Alternatives

A boolean that says whether the level was confirmed carries less. The level itself lets the host check the connector, and record what the provider said.

Letting a connector fail when the provider reports nothing would break the rule of proposal 0001, and would refuse providers that never report a level.

Waiting for a later version would leave protocol 1.2 without the member, and make the method change in 1.3 for every host.

## Unresolved questions

None.

## Decision

Accepted on 2026-12-17 by @aergalant, for the maintainers.

Reasons:

- With proposal 0001 alone, a host cannot tell a level that the provider confirmed from one it did not report. An application that qualifies a level, or records the reported one, needs this difference.
- The change is a compatible addition to a method that protocol 1.2 adds and that is not released, so no existing peer is affected. The review period of compatible additions applies.
- The implementation and its tests in [pull request 21](https://github.com/synaplug/synaplug/pull/21) cover the SDK, the host, and a trial with two existing connectors.

The target version is 1.2.0, with proposals [0001](0001-reasoning-effort.md) and [0002](0002-model-evidence.md).
