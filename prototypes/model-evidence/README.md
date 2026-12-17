# Prototype: partial model evidence

Interoperability evidence for the proposal
[Represent partial model evidence and adapter support](https://github.com/synaplug/synaplug/pull/13).
It is not an implementation: `packages/`, the frozen copies and the published versions are unchanged.

## What it compares

| Peer      | Where it comes from                                                                                                                                                                                                 |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Published | The npm packages `@synaplug/host` 0.1.0, `@synaplug/sdk` 0.3.0, `@synaplug/protocol` 1.1.0                                                                                                                          |
| Proposed  | A copy of `packages/` with the [patch of the accepted proposal 0001](../reasoning-effort/proposed.patch), then [`proposed.patch`](proposed.patch), compiled in `dist/`. Both proposals have 1.2.0 as target version |

The tests open real sessions: signed packages, one process per connector, the real channel. One
connector source is bundled with each SDK.

The patch adds the schema of the proposal and four helpers. `evidenceSupport`, `evidenceLimit` and
`evidenceWithFindings` are the reading rules of the proposal in code. `effortLevelsOf` is the rule of
proposal 0001 on evidence that denies adjustable effort. The helpers are not part of the messages.

## Run it

From this folder, after `pnpm install`:

```sh
pnpm check
```

## Results

Run on 2026-12-17 against commit `e3d20e8`: 123 tests pass on Node.js 22.24.0, 24.2.0 and 26.15.0.
Of these, 29 use real sessions, 91 check the reading rules as a table and 3 compare the schemas.

| Host      | Connector                    | Result                                                                                                      |
| --------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Published | Proposed                     | Works as before. The evidence is dropped. The 1.1 fields are unchanged.                                     |
| Proposed  | Published                    | No evidence arrives. The host reads the 1.1 fields as before.                                               |
| Proposed  | Proposed                     | Every fact arrives as it was sent. Absent evidence and empty evidence stay distinct.                        |
| Proposed  | Faulty                       | One malformed fact makes the whole list invalid and the host ends the session. A published host ignores it. |
| Proposed  | Proposed, one malformed fact | The whole list fails with `INTERNAL_ERROR`. The session goes on. The error does not name the model.         |

- The schemas differ from the published ones by one optional member, besides proposal 0001. The new
  entries pass the frozen schemas of protocol 1.0 and 1.1.
- The findings of a host, such as a probe, complete the evidence. They never override a refusal of the
  connector.
- The reading rule gives one answer for each combination of the two layers, for the eight features
  and the two limits.
- Evidence that denies adjustable effort wins over the levels of proposal 0001, in the host and in
  the connector. No inference starts.
- The rejected designs fail as expected. A limit set to `null` or a new key in `sources` makes a
  published host end the session.
- A list of 2,000 models with complete evidence is accepted. Its JSON text has 1.9 million
  characters, four times the size without evidence.
- With both patches applied to `packages/`, the tests of the host, of the SDK and of the example
  pass. In the protocol package, the same six tests fail as with proposal 0001 alone: the freeze,
  the generated schemas and the version ranges.
- The tests detect twenty-one faults injected one at a time, such as a refusal that is ignored, a ceiling
  given as a fact, an estimate that is accepted or a finding that overrides the connector.

## What it changed in the proposal

The prototype and its review found nine points to settle. The proposal now settles them, and the
prototype follows it.

| Point                             | Rule of the proposal                                                                                        |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Estimates in the evidence         | Refused. A connector that does not know leaves the member out.                                              |
| Limits                            | The ceiling to apply is the smallest known value. A ceiling of the connector is not a fact about the model. |
| What a 1.1 host is told           | The 1.1 fields deny what the evidence denies.                                                               |
| The view of the host in `ai.chat` | For an unknown limit, the 1.1 value with the origin `default`, or no `capabilities`. Both are valid in 1.1. |
| Findings of the host              | They replace or complete the native facts. They never override a refusal of the connector.                  |
| Fields without evidence           | `text`, `imageGeneration`, `pricing` and `costPerCall` keep their 1.1 reading.                              |
| What a malformed fact costs       | The whole `ai.listModels` result, as in proposal 0001.                                                      |
| Later additions                   | A new member is compatible. A new origin is not.                                                            |
| Unknown effort                    | Not a refusal. The levels of proposal 0001 apply.                                                           |

## What it does not cover

- The models are invented. No real provider was called.
- Neither the schema nor the SDK checks that the 1.1 fields deny what the evidence denies. A test shows
  what an older host receives from a connector that breaks this rule.
- How a host stores the evidence, its observation time and its own findings.
- A new form for probe results. The proposal leaves it to another proposal.
