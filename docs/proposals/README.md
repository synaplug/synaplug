# Protocol proposals

A proposal describes one change to the Synaplug protocol: the shape of a message, of the
manifest or of the update feed, the method lists, or a rule that a host or a connector must
follow. Changes that alter none of these (bug fixes in helpers, tests, documentation, tooling)
need no proposal.

The decision rules are in [GOVERNANCE.md](../../GOVERNANCE.md#changing-the-protocol). This page
explains how to write and submit a proposal.

## Writing a proposal

1. Optionally, open an issue with the **Protocol proposal** template to test the idea first.
2. Copy [`0000-template.md`](0000-template.md) to `0000-short-title.md` in this folder, using
   lowercase words separated by hyphens.
3. Fill in every section. Write `None` in a section that does not apply, rather than removing
   it.
4. Open a pull request that adds the file and nothing else. Its title starts with
   `Proposal:`.
5. A maintainer assigns the next free number. Rename the file to that number (`0001-...`,
   `0002-...`), and set the number in its header.

A proposal is precise about the schemas. Give the change as a diff of the zod schemas, or as the
exact fields, types and limits, and state the method or notification it affects. A reviewer must
be able to check the implementation against the proposal line by line, including the diff of
the frozen copy that the implementation regenerates.

## Statuses

| Status        | Meaning                                                                   |
| ------------- | ------------------------------------------------------------------------- |
| `Draft`       | The pull request is open; the proposal is being written or discussed.     |
| `Accepted`    | The maintainers accepted it; an implementation may be submitted.          |
| `Rejected`    | The maintainers declined it; the reasons are recorded in the proposal.    |
| `Withdrawn`   | The authors withdrew it.                                                  |
| `Implemented` | A released version of the package implements it; the version is recorded. |
| `Superseded`  | A later proposal replaces it; the later proposal is linked.               |

Follow the [review periods](../../GOVERNANCE.md#review-periods) in the governance document.
Compatible additions may advance once the review and interoperability checks are complete.
Proposals with broader impact have a minimum comment period. An urgent fix can follow a
shorter review with a recorded decision. Accepted, rejected and withdrawn proposals are all
merged into this folder to preserve the reasoning.

## Index

| Number | Title                                                                       | Status      | Version |
| ------ | --------------------------------------------------------------------------- | ----------- | ------- |
| 0001   | [Negotiate reasoning effort identifiers](0001-reasoning-effort.md)          | Implemented | 1.2.0   |
| 0002   | [Partial model evidence and adapter support](0002-model-evidence.md)        | Implemented | 1.2.0   |
| 0003   | [Report the reasoning effort the provider applied](0003-reported-effort.md) | Implemented | 1.2.0   |
