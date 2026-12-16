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

Run on 2026-12-17 against commit `e3d20e8`: 33 tests pass on Node.js 22.24.0, 24.2.0 and 26.15.0.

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
- The tests detect eight faults injected one at a time, such as a fallback on `ai.chat`, a level
  replaced by another or a list shared between connections.

## Points to settle in the proposal

1. **When the host must list.** The text asks for "a matching model entry for that connection", but
   not for one obtained in the current session. The prototype is strict in the host, which needs a
   list from the session. Its SDK checks the current list of the connector, and lists by itself when
   it has none.
2. **When a list expires.** Nothing says that `connections.changed` makes the lists stale. The
   prototype drops them in the SDK.
3. **What a malformed list costs.** One invalid identifier, a duplicate or a 33rd level makes the
   whole `ai.listModels` result invalid, and the proposed host ends the session. A published host
   ignores the member.
4. **Uppercase identifiers.** The text forwards "the exact identifier", but the pattern accepts
   lowercase letters only. A connector cannot list a provider level named `High` without mapping it.
5. **Which method for a legacy level.** When a connector lists `high`, both methods can carry it. The
   prototype lets the caller choose.
6. **What the provider applied.** The result has no member for it, so a host cannot confirm the
   level. Either the connector must fail when the provider reports another level, or the result needs
   an optional member.
7. **Duplicates in the JSON Schema.** As for the other refinements of the protocol, the generated
   schema does not express that the levels are distinct. The specification must say it.

The specification also describes `ai.delta` as a fragment of an `ai.chat` answer. It must name the
new method too.
