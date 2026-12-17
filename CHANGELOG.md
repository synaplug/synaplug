# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the
packages follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html). The versioning rule
of the protocol is described in [GOVERNANCE.md](GOVERNANCE.md#compatibility-rule).

## [Unreleased]

## [1.2.0] - 2026-12-18

`@synaplug/protocol` 1.2.0 implements protocol API 1.2.0, compatible with 1.1 and 1.0. It is
released with `@synaplug/sdk` 0.4.0 and `@synaplug/host` 0.2.0. See
[Moving to 1.2](docs/spec/versioning.md#moving-to-12).

### Added

- Explicit reasoning effort ([proposal 0001](docs/proposals/0001-reasoning-effort.md)): the
  `ai.chatWithEffort` request, `extendedReasoningEffort` in the `initialize` result and
  `reasoningEffortLevels` in a model entry. A connector forwards a listed level exactly, or fails.
  The result of `ai.chatWithEffort` gives the level the provider reported, in
  `reportedReasoningEffort` ([proposal 0003](docs/proposals/0003-reported-effort.md)).
- Model evidence ([proposal 0002](docs/proposals/0002-model-evidence.md)): the optional `evidence` of a
  model entry tells what the connector knows about the model and what it can carry. `evidenceSupport`,
  `evidenceLimit`, `evidenceWithFindings`, `effortLevelsOf` and `entryWithinEvidence` read it.
- `@synaplug/sdk` 0.4.0: the optional `chatWithEffort` of a chat family. The SDK advertises it and checks
  each level against the current model list. It lowers the capabilities of a model to its evidence.
- `@synaplug/host` 0.2.0: `ai.chatWithEffort`, only for a level listed in the same session.
- A frozen copy of the protocol 1.1 message shapes, which the compatibility test runs as an older peer.
- Host and SDK integration coverage for capability sources and correlated tool results.
- `@synaplug/sdk` provides a connector runtime and a separate `@synaplug/sdk/pack` entry point.
- `@synaplug/host` verifies signed packages and runs trusted connectors in Node.js child processes.
- Maintainers can simulate and publish each npm package independently.

### Changed

- `@synaplug/sdk` and `@synaplug/host` need `@synaplug/protocol` 1.2.
- `@synaplug/sdk` names the model and the member when a model list is malformed, instead of
  `result out of contract for ai.listModels`. The code is still `INTERNAL_ERROR`.
- The JSON Schema file of the messages is `protocol-v1.2.schema.json`. The package no longer ships
  `protocol-v1.1.schema.json`.

## [1.1.0] - 2026-12-08

First public release of the Synaplug protocol, as the `@synaplug/protocol` package. It
implements protocol API version 1.1.0, which is compatible with protocol 1.0.

### Added

- The JSON-RPC 2.0 envelope of the protocol: `classifyRpcMessage`, the request, notification,
  success and failure schemas, and the error codes (`RPC_ERRORS`), with the protocol's own
  codes `REQUEST_CANCELLED`, `PROVIDER_ERROR`, `HOST_REFUSED` and `NOT_IMPLEMENTED`.
- The protocol messages, by direction: `initialize`, `$/ping`, `shutdown`, `connections.changed`
  and `$/cancelRequest` from the host; `host.secrets.get`, `host.secrets.set`,
  `host.oauth.authorize`, `$/progress`, `host.log` and `host.netlog` from the connector.
  `REQUEST_SCHEMAS` and `NOTIFICATION_SCHEMAS` give the schemas of every method.
- The `ai.chat` family, version 1: `ai.listModels`, `ai.testConnection`, `ai.probeModel`,
  `ai.chat` with streamed `ai.delta` notifications, model capabilities and their origins, and
  provider errors.
- Image generation in the `ai.chat` family: `ai.generateImage` and `ai.editImage`, enabled by
  the `image-generation` and `image-edit` features.
- Declared model prices, the per-call cost class (`costPerCall`), the measured price of a call
  (`usage.priceUsd`), and `estimateChatCost`.
- The `design.mockup` family, version 1: `mockup.generate`, `mockup.edit`,
  `mockup.applyDesignSystem`, `mockup.newRemoteProject`, `mockup.recover`, `mockup.openTurn`,
  `mockup.importImage`, `mockup.testConnection` and `mockup.extension`.
- `RpcPeer`, a reference JSON-RPC peer for hosts and connectors, with validation of every
  message, cancellation and closing.
- The `synaplug/1` manifest: `manifestSchema`, `readManifest` and `judgeCompatibility`. The
  `protocol` field declares the range of protocol versions a connector serves.
- The permission model: network, files, processes and environment variables, the computed
  permission level, and the consent helpers.
- The `@synaplug/protocol/feed` entry point: the signed update feed format (`catalog.json`),
  its reading rules (`serial`, expiry, withdrawn versions, update planning), and third-party
  updates declared in the manifest's `updates` field.
- JSON Schema files (draft 2020-12) for the protocol messages, the manifest and the update
  feed, generated from the zod schemas.
- Frozen copies of the protocol 1.0 and 1.1 message shapes, a freeze test, and a compatibility
  test that runs the 1.0 schemas against messages of methods that 1.0 already had.

[Unreleased]: https://github.com/synaplug/synaplug/compare/v1.2.0...HEAD
[1.2.0]: https://github.com/synaplug/synaplug/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/synaplug/synaplug/releases/tag/v1.1.0
