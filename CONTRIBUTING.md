# Contributing to Synaplug

Thank you for your interest in Synaplug. This document explains how to set up the repository,
which checks a change must pass, and how changes to the protocol itself are made.

By taking part in this project you agree to follow its [code of conduct](CODE_OF_CONDUCT.md).

## Repository layout

| Path                        | Contents                                                                 |
| --------------------------- | ------------------------------------------------------------------------ |
| `packages/protocol`         | The `@synaplug/protocol` package: the source of truth for the protocol.  |
| `packages/host`             | Signed package inspection and Node.js host.                              |
| `packages/sdk`              | Node.js connector runtime and package builder.                           |
| `packages/protocol/src`     | The zod schemas, the reference peer, the manifest and the feed format.   |
| `packages/protocol/test`    | The tests, including the frozen copies of the protocol (`test/frozen/`). |
| `packages/protocol/schemas` | The JSON Schema files generated from the zod schemas.                    |
| `docs/`                     | The documentation, including the specification and the proposals.        |

## Set up

You need:

- **Node.js 22.18 or later.** The package itself runs on Node.js 22, but the tooling runs a
  TypeScript script directly with `node`, which needs type stripping. The repository's
  `.node-version` names the version the maintainers use.
- **pnpm 12.** The exact version is pinned by the `packageManager` field of the root
  `package.json`. Install pnpm by following the instructions on [pnpm.io](https://pnpm.io/installation),
  or let Corepack 0.37 or later provide it (older Corepack releases cannot install pnpm 12).

Then, from the repository root:

```sh
pnpm install
```

## Commands

Run these from the repository root. `build`, `typecheck` and `test` run in every package of the
workspace; `lint`, `format` and `format:check` cover the whole repository at once.

| Command             | What it does                                        |
| ------------------- | --------------------------------------------------- |
| `pnpm build`        | Builds every package (`dist/`).                     |
| `pnpm typecheck`    | Type-checks the sources, the tests and the scripts. |
| `pnpm lint`         | Runs ESLint.                                        |
| `pnpm format`       | Formats the repository with Prettier.               |
| `pnpm format:check` | Checks the formatting without writing.              |
| `pnpm test`         | Runs package and tooling tests.                     |

The JSON Schema files of `packages/protocol/schemas/` are generated from the zod schemas:

```sh
pnpm --filter @synaplug/protocol schemas
```

This builds the package, then rewrites `schemas/` from `dist/`. A test fails when the committed
files no longer match what the zod schemas produce, so run this command whenever a change
touches a schema, and commit the result. Never edit these files by hand.

A pull request is ready for review when `pnpm build`, `pnpm typecheck`, `pnpm lint`,
`pnpm format:check` and `pnpm test` all pass.

`pnpm check` runs every check of the continuous integration, in the same order: the five
commands above, then `pnpm schemas:check` (the JSON Schema files are up to date),
`pnpm docs:api:check` and `pnpm docs:coverage:check` (the API reference and the coverage table
are up to date), `pnpm package:check` (the contents of the package archive, publint and the
types of the entry points) and `pnpm licenses:check` (the licenses of the runtime
dependencies). Run it before you push. `pnpm dco:check main HEAD` checks the `Signed-off-by`
lines of your commits, as the DCO workflow does on a pull request.

## The protocol freeze

The protocol is frozen. Committed copies under `packages/protocol/test/frozen/` hold the shape of
every message and of the manifest:

- `protocol-v1.0.frozen.json` and `protocol-v1.1.frozen.json` are the earlier versions. They are never
  modified. The compatibility test runs their JSON Schemas, as an older peer would, against the
  messages of the current version.
- `protocol-v1.frozen.json` is the current version of protocol 1. The freeze test fails on any
  difference between it and the current schemas.

These rules follow:

- **Never regenerate a frozen copy to make a test pass.** A failing freeze test means that the
  change alters the protocol. Either the change is a mistake, or it is a protocol change.
- **A protocol change follows the [proposal process](GOVERNANCE.md#changing-the-protocol).**
  Open a proposal first. Only once it is accepted does a pull request implement it: the schemas,
  the version bump, a copy of the previous minor version kept beside it, the regenerated copy of the current version (the freeze test rewrites it
  when run with `SYNAPLUG_FREEZE=write`), the regenerated JSON Schema files, and the changelog.
  The reviewers check that the diff of the frozen copy matches the accepted proposal exactly.
- A change that does not alter the shape of any message or of the manifest (a bug fix in a
  helper, a comment, a test, the documentation) needs no proposal.

## Developer Certificate of Origin

This project uses the [Developer Certificate of Origin](https://developercertificate.org/)
(DCO) instead of a contributor license agreement. By adding a `Signed-off-by` line to a commit,
you certify the statements of the DCO for that commit: in short, that you wrote the change or
otherwise have the right to submit it under the project's license.

- **Every commit carries a `Signed-off-by` line** with your real name and an email address you
  use. `git commit -s` adds it from your Git configuration:

  ```text
  Signed-off-by: Your Name <you@example.org>
  ```

  The email address of that line must be the one of the commit's author or committer, as
  `git commit -s` writes it.

- A pull request with an unsigned commit cannot be merged. To sign the commits of your branch
  after the fact, run `git rebase --signoff main`, then force-push the branch.
- **Code written with a coding assistant** is welcome under the same rule: the person who
  submits it reads and understands every line, takes responsibility for it, and signs the
  commit. A coding assistant cannot sign a commit: the certificate is a statement that only a
  person can make.

## Commits

- One logical change per commit.
- The subject line is in the imperative mood, at most 72 characters, without a trailing period:
  `Reject an empty connection id in ai.chat`. A scope prefix is welcome when it helps:
  `protocol: ...`, `docs: ...`, `ci: ...`.
- The body, when needed, explains why the change is made, wrapped at 72 characters.
- Keep commit messages factual. No links to private resources, no tracking references.

## Pull requests

- Keep a pull request focused on one subject. Open an issue first for anything larger than a
  small fix, so that the approach can be agreed before you spend time on it.
- Fill in the pull request template. Link the issue, and for a protocol change the accepted
  proposal.
- Add or update tests with every behavior change.
- Add an entry under `Unreleased` in [CHANGELOG.md](CHANGELOG.md) for any change visible to a
  user of the package or a reader of the specification.
- Write the code, comments, documentation and messages in English, in plain and precise
  language.
- Use neutral example values: `acme.llm`, `example.org`, `test-host`. Never put a real person's
  name, an email address, a local path or a secret in the code, the tests or the documentation.
- A maintainer merges the pull request once the checks pass and a code owner has approved it.

## Release one package

Use [Release](https://github.com/synaplug/synaplug/actions/workflows/release.yml) on `main`. Each run handles one package.
The SDK and host require a published version of `@synaplug/protocol` in their peer range.
They can ship independently.

1. Check the version in `packages/<library>/package.json` and confirm that it is unused on npm.
   Choose `protocol`, `sdk` or `host` and enter the exact version, without a leading `v`.
2. Run with the default `dry-run` mode. Review the CI results, archive contents, tag and SHA-256.
   Download the `package` artifact to test it in a separate project. The simulation runs offline
   without publication credentials, so it cannot verify npm permissions or version availability.
3. For a first publication, check that the protected `npm` environment has an `NPM_TOKEN`
   allowed to create the package under the scope. For later releases, configure
   [trusted publishing](https://docs.npmjs.com/trusted-publishers/) for each package with
   this repository, `release.yml` and the `npm` environment.
4. To publish, start a new run with `publish` and the same inputs on the reviewed commit.
   This run builds a fresh archive. Check the commit, package, version, tag and checksum
   again before approving the `npm` deployment. Investigate any difference from the dry run.
5. The publish job verifies the checksum and publishes with provenance. Stable versions use
   `latest` and prereleases use `next`. Verify the version, tag and provenance on npm.

## Questions

- A question about the specification: open an issue with the **Specification question**
  template.
- A bug: open an issue with the **Bug report** template.
- An idea for the protocol: open an issue with the **Protocol proposal** template, then follow
  the [proposal process](docs/proposals/README.md).
- A security issue: never open a public issue. Follow the [security policy](SECURITY.md).

## License

By contributing, you agree that your contributions are licensed under the
[MIT License](LICENSE) of the project.
