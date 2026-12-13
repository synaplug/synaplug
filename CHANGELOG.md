# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the
packages follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html). The versioning rule
of the protocol is described in [GOVERNANCE.md](GOVERNANCE.md#compatibility-rule).

## [Unreleased]

### Added

- Host and SDK integration coverage for capability sources and correlated tool results.
- `@synaplug/sdk` provides a connector runtime and a separate `@synaplug/sdk/pack` entry point.
- `@synaplug/host` verifies signed packages and runs trusted connectors in Node.js child processes.
- Maintainers can simulate and publish each npm package independently.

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

[Unreleased]: https://github.com/synaplug/synaplug/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/synaplug/synaplug/releases/tag/v1.1.0
