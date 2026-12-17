# Governance

This document describes who makes decisions in the Synaplug project, how the protocol evolves,
and how to become a maintainer.

## Roles

- **Contributors** are everyone who opens an issue, comments, reviews or submits a pull
  request.
- **Maintainers** review and merge pull requests, triage issues, decide on protocol proposals,
  publish releases, and enforce the [code of conduct](CODE_OF_CONDUCT.md). The maintainers are
  the members of the `maintainers` team of the `synaplug` organization on GitHub, which
  [`.github/CODEOWNERS`](.github/CODEOWNERS) names as code owner.

## Decisions

The maintainers decide. They seek consensus first: a decision is taken in public, on the issue
or pull request concerned, and any contributor may comment.

- **Ordinary changes** include bug fixes, tests, documentation, tooling and provider adapter
  updates that preserve the protocol contract. They are merged once a maintainer has approved
  them and the checks pass.
- **Protocol changes** follow the proposal process below.
- When consensus cannot be reached, the maintainers decide by a simple majority of those who
  take part. A maintainer who has a conflict of interest on a question says so and does not
  vote on it.

## Changing the protocol

A protocol change is any change to the shape of a message, of the manifest or of the update
feed, to the method lists, or to a rule that a host or a connector must follow. It goes through
these steps:

1. **Discuss.** Open an issue with the **Protocol proposal** template to describe the problem
   and the idea. This step is optional, but it avoids writing a proposal that has no chance.
2. **Propose.** Open a pull request that adds a proposal under [`docs/proposals/`](docs/proposals/),
   from the [template](docs/proposals/0000-template.md). The proposal states the problem, the
   exact change to the schemas, its compatibility class (compatible or breaking), and the
   version bump it requires.
3. **Review.** The authors update the proposal as the public discussion progresses.
   [Review periods](#review-periods) depend on the proposal's impact and urgency.
4. **Decide.** The maintainers accept or reject the proposal, and give their reasons in the pull
   request. An accepted proposal is merged with the status `Accepted`; a rejected one is merged
   with the status `Rejected`, so that the reasoning is kept.
5. **Implement.** A separate pull request implements the accepted proposal: the zod schemas, the
   version bump, the regenerated frozen copy and JSON Schema files, the tests, the
   specification and the changelog. It links the proposal, which then moves to `Implemented`
   when a release ships it.

The proposal process is described in more detail in [docs/proposals/README.md](docs/proposals/README.md).

### Review periods

- **Compatible additions.** Maintainers may decide as soon as the review is complete and the
  interoperability tests pass for the affected old and new peers. Link the results in the
  proposal. A standalone prototype can supply this evidence. Preserve existing behavior and
  guarantees to use this review period.
- **Changes with broader impact.** Keep proposals open for public comment for at least 14 days
  when they break compatibility, change existing authorization, privacy or security guarantees,
  or raise a material concern that a maintainer asks the community to review.
- **Urgent fixes.** If waiting would prolong a material outage or security exposure and an
  adapter fix cannot resolve it, the maintainers may shorten the comment period under the usual
  decision rules. Limit the change to what is needed to restore service or contain the issue.
  Record why the shorter period is needed, the impact on existing peers, the tests run and the
  migration or rollback where applicable. Normal review and checks still apply.

## Compatibility rule

Every peer validates every message it receives against its own schemas, and a message that
fails them is a fault. This gives the rule:

- **A compatible change** is an OPTIONAL field in a message, or a new method. An older peer
  still accepts a message that carries a field it does not know, and it answers a new method
  with `METHOD_NOT_FOUND`. A compatible change bumps the minor version of the protocol API
  (`SYNAPLUG_PROTOCOL_API`, for example `1.1.0` to `1.2.0`).
- **A breaking change** is everything else, in particular an extra value in a closed list, a new
  required field, a narrower limit, or a removed method. A breaking change bumps the major
  version of the protocol API and the protocol number (`SYNAPLUG_PROTOCOL`).
- The manifest and the update feed are read strictly: an unknown field makes them invalid. A
  manifest that uses a field added in a later version is therefore refused by a host that
  predates it; a connector that uses the field declares a `protocol` range that starts at the
  version that added it. A new shape of the update feed goes through a new `format` number,
  which older hosts refuse without applying anything.

The tests enforce the rule: the freeze test compares the current shapes with the frozen copy of
the current version, and the compatibility test checks the current schemas against the frozen
copy of version 1.0, which is never modified.

## Becoming a maintainer

A contributor becomes a maintainer when the current maintainers invite them. They look for a
sustained record of good contributions and reviews, sound judgment on the protocol's
compatibility, and conduct in line with the code of conduct. Any maintainer may propose a
contributor; the invitation needs the agreement of the other maintainers, without objection.

A maintainer may step down at any time by asking the other maintainers to remove them from the
`maintainers` team. A maintainer who has been inactive for six months may be moved to
emeritus status by the other maintainers, after asking them.

## Changes to this document

A change to this document is proposed in a pull request and needs the approval of a majority of
the maintainers.
