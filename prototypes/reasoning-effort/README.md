# Prototype: negotiated reasoning effort

Interoperability evidence for the proposal
[Negotiate reasoning effort identifiers](https://github.com/synaplug/synaplug/pull/16). It is not
an implementation: `packages/`, the frozen copies and the published versions are unchanged.

## What it compares

| Peer      | Where it comes from                                                                        |
| --------- | ------------------------------------------------------------------------------------------ |
| Published | The npm packages `@synaplug/host` 0.1.0, `@synaplug/sdk` 0.3.0, `@synaplug/protocol` 1.1.0 |
| Proposed  | A copy of `packages/` with [`proposed.patch`](proposed.patch), compiled in `dist/`         |

The tests open real sessions: signed packages, one process per connector, the real channel. One
connector source is bundled with each SDK. Each inference is a request to a fake HTTP provider, so
"no inference" is observed outside the connector.

## Run it

From this folder, after `pnpm install`:

```sh
pnpm check
```

## Results

Run on 2026-12-17 against commit `e3d20e8`: 36 tests pass on Node.js 22.24.0, 24.2.0 and 26.15.0.

| Host      | Connector | Result                                                                                              |
| --------- | --------- | --------------------------------------------------------------------------------------------------- |
| Published | Proposed  | Works as before. The new members are dropped. A new level is refused with no inference.             |
| Proposed  | Published | The host refuses the new method locally. The three levels of `ai.chat` still work.                  |
| Proposed  | Proposed  | Each listed level reaches the provider unchanged, with fragments, usage, cancellation and errors.   |
| Any       | Faulty    | A missing advertisement, a refused method or an unlisted level causes no inference and no fallback. |

- The schemas differ from the published ones by one request method and two optional members. The
  new messages pass the frozen schemas of protocol 1.0 and 1.1.
- The two rejected designs fail as the proposal says. A published connector refuses a fourth value
  in `ai.chat`. It silently drops a new optional member and runs with its default.
- With the patch applied to `packages/`, the tests of the host, of the SDK and of the example
  pass. In the protocol package, six tests fail: the freeze, the generated schemas and the version
  ranges. They are the tests an accepted proposal updates.
- The tests detect twelve faults injected one at a time, such as a fallback on `ai.chat`, a level
  replaced by another, a list shared between connections or a mismatch returned as a success.

## What it changed in the proposal

A first version of the prototype left seven points open. The proposal now settles them, and the
prototype follows it.

| Point                               | Rule of the proposal                                                                              |
| ----------------------------------- | ------------------------------------------------------------------------------------------------- |
| When the host must list             | In the current session. The connector checks its own list and obtains one if it has none.         |
| When a list expires                 | At each `connections.changed`, for both peers.                                                    |
| What a malformed list costs         | The whole `ai.listModels` result is invalid. The proposed host then ends the session.             |
| Uppercase identifiers               | Accepted. `high` and `High` are two identifiers.                                                  |
| Which method carries a legacy level | Either one, when the list contains it. The host chooses.                                          |
| What the provider applied           | The connector fails when the provider reports another level. No report: the level is unconfirmed. |
| Distinct levels in the JSON Schema  | The generated schema does not express the rule, so each peer checks it.                           |

## What it does not cover

- The provider is a fake one. No real provider was called.
- The host keeps the same connections for a whole session and never sends `connections.changed`. Only
  the connector side of that rule is tested.
- The comparison with the level the provider reports is in the test connector. The SDK documents the
  rule but cannot check it for a connector.
- How a host presents a level that the provider did not confirm.
