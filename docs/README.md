# Synaplug documentation

This folder documents the Synaplug connector protocol, version 1.2, and its reference package [`@synaplug/protocol`](../packages/protocol/README.md). The code of `packages/protocol` is the source of truth: where a page and the code disagree, the code wins, and the difference is a documentation bug.

| Section                                   | Content                                                                                   |
| ----------------------------------------- | ----------------------------------------------------------------------------------------- |
| [Specification](#specification)           | The normative description of the protocol, in reading order.                              |
| [Guides](#guides)                         | Step-by-step guides built on runnable examples.                                           |
| [Protocol proposals](#protocol-proposals) | How the protocol changes, and the proposals submitted so far.                             |
| [API reference](#api-reference)           | The exported symbols of `@synaplug/protocol`, generated from the source.                  |
| [Coverage](#coverage)                     | Which exported symbols the specification describes, and where, generated from the source. |

## Specification

The specification lives in [`spec/`](spec/). Start with the overview, then read the pages in this order, or go straight to the topic you need.

Start here:

1. [Synaplug overview](spec/overview.md): the parts of the standard, the life of a session, the npm package, and the conventions of the specification (key words, "Unspecified" and "Known limitation" boxes).
2. [Glossary](spec/glossary.md): host, connector, family, capability, connection, feed and the other terms used everywhere.

Messages and sessions:

3. [JSON-RPC envelope](spec/json-rpc.md): message shapes, identifiers, error codes, directions.
4. [Transport](spec/transport.md): what the package leaves open, and the informative Node.js binding.
5. [Lifecycle and base messages](spec/lifecycle.md): `initialize`, version negotiation, the connection view, `connections.changed`, `$/ping`, `shutdown`, `$/cancelRequest`, `$/progress`, `host.log`, `host.netlog`.
6. [Host services](spec/host-services.md): `host.secrets.get`, `host.secrets.set`, `host.oauth.authorize`.
7. [Reference peer](spec/reference-peer.md): `RpcPeer`, the reference implementation of one end of the channel.

Families:

8. [The `ai.chat` family](spec/ai-chat.md): conversations, explicit reasoning effort, content blocks, tools, streaming with `ai.delta`, provider errors.
9. [Models](spec/models.md): `ai.listModels`, `ai.testConnection`, `ai.probeModel`, model capabilities, their sources and the evidence behind them.
10. [Model pricing and cost estimation](spec/pricing.md): declared prices, measured prices, `estimateChatCost`.
11. [Image generation and editing](spec/images.md): `ai.generateImage` and `ai.editImage`, a capability of `ai.chat` models.
12. [The `design.mockup` family](spec/design-mockup.md): mockup providers, features, outcomes.

Packaging and distribution:

13. [Connector manifest](spec/manifest.md): the `synaplug/1` manifest and how a host reads it.
14. [Permissions](spec/permissions.md): declared permissions, computed level, user consent.
15. [Update feeds](spec/feed.md): the signed `catalog.json` format, update plans, address admission, third-party updates.

Across the protocol:

16. [Versioning and compatibility](spec/versioning.md): version numbers, moving to 1.2, the compatibility rule, frozen copies.
17. [Limits](spec/limits.md): every size and count bound, and what is not bounded.
18. [Security considerations](spec/security.md): the trust model, and what is left to the host.
19. [Conformance](spec/conformance.md): how to check an implementation, and checklists for hosts and connectors.
20. [Unspecified points and known limitations](spec/unspecified.md): every open point of protocol 1.2, by topic.

## Guides

See [`guides/`](guides/README.md). The guides build on the example package [`examples/minimal`](../examples/minimal), which runs a connector and a host against each other.

- [Write a minimal connector](guides/minimal-connector.md)
- [Write a minimal host](guides/minimal-host.md)

## Protocol proposals

The protocol changes only through proposals. [`proposals/`](proposals/README.md) explains how to write and submit one, and lists the proposals and their status. Start from the [template](proposals/0000-template.md). The decision rules are in [GOVERNANCE.md](../GOVERNANCE.md).

## API reference

[`api/`](api/) is the reference of the symbols exported by `@synaplug/protocol` and `@synaplug/protocol/feed`, generated from the source code.

## Coverage

[`coverage.md`](coverage.md) is the coverage table: it relates the exported symbols of the package to the specification pages that describe them. It is generated from the source code.

## Elsewhere in the repository

- [Package README](../packages/protocol/README.md): install the package and run the examples.
- [Changelog](../CHANGELOG.md)
- [Contributing](../CONTRIBUTING.md) and [Security policy](../SECURITY.md)
