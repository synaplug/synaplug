# Glossary

This page defines the terms used across the Synaplug specification, in alphabetical order. Each entry links to the page that specifies the term in detail. Code identifiers are given in backticks; in them, `core` means the host and `plugin` means the connector (see [the naming convention](overview.md#the-core-and-plugin-naming-convention)).

Source: [`protocol.ts`](../../packages/protocol/src/protocol.ts), [`jsonRpc.ts`](../../packages/protocol/src/jsonRpc.ts), [`rpcPeer.ts`](../../packages/protocol/src/rpcPeer.ts), [`manifest.ts`](../../packages/protocol/src/manifest.ts), [`permissions.ts`](../../packages/protocol/src/permissions.ts), [`imageGeneration.ts`](../../packages/protocol/src/imageGeneration.ts), [`mockup.ts`](../../packages/protocol/src/mockup.ts), [`pricing.ts`](../../packages/protocol/src/pricing.ts), [`feed/catalog.ts`](../../packages/protocol/src/feed/catalog.ts), [`feed/thirdPartyUpdates.ts`](../../packages/protocol/src/feed/thirdPartyUpdates.ts)

## C

**Cancellation.** The `$/cancelRequest { id }` notification asks the receiver to stop serving the request with that id. In the reference peer, the cancelled call fails at once on the caller's side with `REQUEST_CANCELLED` (`-32800`). See [lifecycle.md](lifecycle.md).

**Capability declaration.** An entry of the manifest's `capabilities` array: a family name, its version and optional features (`capabilityDeclarationSchema`). Despite the field name, it declares a family, not a model capability. See [manifest.md](manifest.md).

**Capability source.** Where the value of a model capability comes from: `declared` by the provider, `detected` by a probe, `manual` (corrected by hand) or `default` (`CAPABILITY_SOURCES`). The six v1 fields carry it in `sources`, later fields in `extraSources`. See [models.md](models.md).

**Catalog.** A signed `catalog.json` document that lists connectors and their versions, with a `serial`, a publication instant and an expiry instant. Its detached Ed25519 signature is the file `catalog.json.sig`. See [feed.md](feed.md).

**Connection.** One configured account or endpoint of a connector, owned by the host: an id, a name, non-secret settings and secrets. The manifest declares the fields a connection has. See [host-services.md](host-services.md).

**Connection draft.** A connection as entered but not yet saved (`connectionDraftSchema`): its name, non-secret settings and secrets, passed to `ai.testConnection` for that single call only. See [models.md](models.md).

**Connection field.** A field of a connection, declared in the manifest's `connection.fields`, with an id, a type (`text`, `secret`, `url`, `number` or `boolean`), a `required` flag, a localized label and an optional default. See [manifest.md](manifest.md).

**Connection state.** The verdict of a connection test: `ok`, `auth`, `unreachable` or `incompatible` (`CONNECTION_STATES`, `MOCKUP_CONNECTION_STATES`). See [models.md](models.md).

**Connection view.** A connection as the connector sees it (`ConnectionView`): id, name, non-secret settings and the names of the secret fields that have a stored value, never the secrets themselves. See [lifecycle.md](lifecycle.md#the-connection-view).

**Connector.** The program inside a package that serves one or more families in its own process and talks to an outside service on behalf of the host. Code identifiers call it "plugin". See [overview.md](overview.md#connector).

**Consent scope.** The canonical form of what the user's consent covers (`ConsentScope`): file, process and environment permissions, sorted and without duplicates, keeping the widest file access. See [permissions.md](permissions.md).

**Content block.** One element of a chat message or chat result, discriminated by `type`: `text`, `image`, `tool_use`, `tool_result` or `provider_state`. See [ai-chat.md](ai-chat.md).

**Core.** The name code identifiers use for the host, as in `CORE_REQUESTS` or `coreCapabilitiesSchema`. See [overview.md](overview.md#the-core-and-plugin-naming-convention).

**Cost estimate.** The result of `estimateChatCost` (`CostEstimate`): `measured` (the connector gave the price), `estimated` (from the declared pricing), `free` (no per-call cost) or `unknown`. See [pricing.md](pricing.md).

**Cost per call.** A model capability (`costPerCall`, `COST_PER_CALL`): `metered` when every call is billed by usage, `none` when there is no per-call cost, for example a local model. Absent means unknown. See [pricing.md](pricing.md).

## D

**Deadline.** In `design.mockup` since protocol 1.1, the optional `deadlineAt` of a generation or an edit: a positive integer time taken from the host's `Date.now()` on the same machine. See [design-mockup.md](design-mockup.md).

**Delta.** A piece of streamed output, sent with the `ai.delta` notification and tied to a request id. Its `type` is `delta` (answer text) or `thinking` (reasoning text). See [ai-chat.md](ai-chat.md).

**Design system.** The visual identity applied to mockups: stored at the provider (feature `design-system.remote`) or sent as text in the prompt (feature `design-system.prompt`), and set with `mockup.applyDesignSystem`. See [design-mockup.md](design-mockup.md).

## E

**Entry point.** The file the host runs to start a connector: the manifest's `entry.main`, a plain relative path that must be listed in `files`, with `entry.runtime` set to `node`. It is distinct from the two npm entry points of `@synaplug/protocol` ([overview.md](overview.md#the-npm-package-synaplugprotocol)). See [manifest.md](manifest.md).

**Envelope.** The JSON-RPC 2.0 frame around every message: `"jsonrpc": "2.0"` plus, depending on the kind, `id`, `method`, `params`, `result` or `error`. Only objects are accepted, so JSON-RPC batches are not. See [json-rpc.md](json-rpc.md).

**Extension.** A provider-specific operation of a `design.mockup` connector, declared with one `extension:<name>` feature each and called through `mockup.extension`. The host calls only the declared names. See [design-mockup.md](design-mockup.md).

**Evidence.** What a connector knows about one model, fact by fact (`ModelEvidence`), since protocol 1.2: facts about the model (`native`) and what the connector can carry (`adapter`). A missing fact is unknown. See [models.md](models.md#model-evidence).

**Extra sources.** The `extraSources` record (since protocol 1.1) that carries the capability sources of capabilities tracked after v1 (`imageGeneration`, `text`, `pricing`, `costPerCall`). Its keys are free-form so that an older peer still accepts the message. See [models.md](models.md).

## F

**Family.** A named, versioned set of methods for one kind of service. Protocol 1.2 defines `ai.chat` version 1 and `design.mockup` version 1. See [overview.md](overview.md#families-and-capabilities).

**Fault.** An invalid or unacceptable received message (a protocol error). The reference peer reports it through `onProtocolError`, and the receiving side treats the other side as faulty. See [reference-peer.md](reference-peer.md).

**Feature.** A string in a capability declaration's `features` that enables an optional part of a family, such as `image-generation` in `ai.chat` or `output.html` in `design.mockup`. See [manifest.md](manifest.md).

**Feed.** A signed update document in the `catalog.json` format: the official catalog, or the feed a third-party connector declares in the manifest's `updates` field. See [feed.md](feed.md).

**Finish reason.** Why a chat result ended (`finishReason`): `stop`, `tool_use` or `max_tokens`. Optional. See [ai-chat.md](ai-chat.md).

**Frozen copy.** A JSON snapshot of the protocol's schemas kept with the tests (`test/frozen/`), which the tests compare with the current schemas to catch any incompatible change. See [versioning.md](versioning.md).

## H

**Host.** The application that installs, starts and calls connectors, holds connections and secrets, and validates every message it receives. Code identifiers call it "core". See [overview.md](overview.md#host).

**Host service.** A request or notification the connector sends to the host under the `host.` prefix: `host.secrets.get`, `host.secrets.set`, `host.oauth.authorize`, `host.log` and `host.netlog`. See [host-services.md](host-services.md) for the requests and [lifecycle.md](lifecycle.md) for the two notifications.

## I

**Image bytes.** Image data carried as a `Uint8Array` of at most 25 MiB (`imageBytesSchema`), never as a string. Used by image generation and by `design.mockup`. See [images.md](images.md).

**Image generation.** A capability of an `ai.chat` model since protocol 1.1, not a separate family. It is served through `ai.generateImage` and `ai.editImage` when the connector declares the `image-generation` and `image-edit` features. See [images.md](images.md).

## K

**Known limitation.** A behavior that the schemas or the reference implementation fix today but that is debatable. It is marked with a box and listed with the other open points. See [unspecified.md](unspecified.md).

## L

**Localized text.** A map from a locale key (2 to 8 characters) to a string of at most 512 characters (`localizedTextSchema`), used for names, descriptions and labels. See [manifest.md](manifest.md).

## M

**Manifest.** The JSON description of a connector package, format `synaplug/1` (`manifestSchema`). It is read strictly: an unknown field makes it invalid. See [manifest.md](manifest.md).

**Mockup capabilities.** The structured reading of a `design.mockup` declaration's features by `mockupCapabilitiesOf` (`MockupCapabilities`): outputs, edit and reference modes, design system, devices, pixel ratio, time limit, and the protocol 1.1 additions. See [design-mockup.md](design-mockup.md).

**Mockup outcome.** The result of `mockup.generate` or `mockup.edit` (`mockupOutcomeSchema`), discriminated by `status`: `delivered`, `empty`, `unavailable`, `lost` or `failed`. See [design-mockup.md](design-mockup.md).

**Model capabilities.** What one model can do (`ModelCapabilities`): context window, maximum output, vision, tools, forced tool choice, reasoning, prompt cache, streaming, and since protocol 1.1 text output, image generation, pricing and cost per call. See [models.md](models.md).

**Model entry.** One model in the result of `ai.listModels` (`ModelEntry`): its id at the provider without a prefix, a display name, its capabilities and its origin (`declared`, `detected` or `manual`). See [models.md](models.md).

## N

**Net guard.** A testing aid of a connector runtime that refuses network calls outside the loopback interface and reports each call with `host.netlog`. It is not a defence against a malicious connector. See [lifecycle.md](lifecycle.md).

**Notification.** A JSON-RPC message with a `method` and no `id`. It gets no response. See [json-rpc.md](json-rpc.md).

## O

**Official publisher.** The reserved publisher id `synaplug` (`OFFICIAL_PUBLISHER`), for connectors signed with the official key. Such connectors follow the official catalog and may not declare `updates`. See [feed.md](feed.md).

## P

**Package.** The distributable file of a connector, named with the `.synaplug` extension in feed URLs. Its manifest lists the files it ships (1 to 500), each with a SHA-256 digest and a size. See [manifest.md](manifest.md).

**Permission level.** The level computed from a connector's permissions (`permissionLevelOf`, `PERMISSION_LEVELS`): `isolated` (no file and no process permission), `files` or `unsandboxed` (processes). It is never declared. See [permissions.md](permissions.md).

**Permissions.** The manifest block (`permissionsSchema`) that declares the network origins, files, processes and environment variables a connector needs, plus the `oauth` and `storage` flags. See [permissions.md](permissions.md).

**Pinned key.** The Ed25519 public key of a third-party feed, fixed at first installation. An update package that declares a different key is refused (`judgeKeyContinuity`). See [feed.md](feed.md).

**Plugin.** The name code identifiers use for the connector, as in `PLUGIN_REQUESTS` or `PluginPermissions`. See [overview.md](overview.md#the-core-and-plugin-naming-convention).

**Pricing.** The declared price of a text model in US dollars per million tokens (`modelPricingSchema`), since protocol 1.1. It is an estimate; the measured `usage.priceUsd` takes precedence. See [pricing.md](pricing.md).

**Probe.** A real test of one model's capabilities, run by `ai.probeModel`. Its observed verdicts are `yes`, `no` or `unknown` (`PROBE_VERDICTS`). See [models.md](models.md).

**Product.** The host application as it describes itself to the checks (`ManifestProduct`, `CatalogProduct`): an id, its connector API version, the families it serves and the protocol version it serves. See [manifest.md](manifest.md).

**Progress.** The `$/progress` notification: an optional message and an optional fraction between 0 and 1 for the request with the given id. See [lifecycle.md](lifecycle.md).

**Project key.** In `design.mockup`, an opaque key the host derives for one of its projects: 16 to 64 lowercase hexadecimal characters, never the project's path. See [design-mockup.md](design-mockup.md).

**Protocol API version.** The semantic version of the protocol, `1.2.0` (`SYNAPLUG_PROTOCOL_API`). A manifest targets it with its `protocol` range; the host sends it as `initialize.protocolVersion`. See [versioning.md](versioning.md).

**Protocol number.** The protocol's major number, `1` (`SYNAPLUG_PROTOCOL`), sent as `initialize.protocol`. See [versioning.md](versioning.md).

**Provider.** The outside service a connector talks to, such as a model API or a mockup service. See [ai-chat.md](ai-chat.md).

**Provider error.** A failure of the provider, returned with the error code `PROVIDER_ERROR` (`-32001`) and a `data` object whose `kind` is one of `PROVIDER_ERROR_KINDS`. See [ai-chat.md](ai-chat.md).

**Provider state.** A content block of type `provider_state`: opaque data tagged with a provider name, at most 262,144 characters (`PROTOCOL_LIMITS.providerStateBytes`). See [ai-chat.md](ai-chat.md).

**Publisher.** The party that distributes a connector, with an id and a name. The connector id has the form `<publisher>.<name>` (`publisherOf`). See [manifest.md](manifest.md).

## R

**Range.** A version constraint: exact `x.y.z`, caret `^x.y.z`, tilde `~x.y.z` or minimum `>=x.y.z`, evaluated by `rangeCovers`. See [versioning.md](versioning.md).

**Reference peer.** `RpcPeer`, the symmetric JSON-RPC peer used by both the host and the connector. It validates, correlates and cancels messages, with no process and no timer of its own. See [reference-peer.md](reference-peer.md).

**Remote reference.** An opaque record (`RemoteRef`) that identifies a screen at a mockup provider. The host stores it and returns it unchanged. See [design-mockup.md](design-mockup.md).

**Request.** A JSON-RPC message with a `method` and an `id`. The receiver answers with a result or an error that carries the same id. See [json-rpc.md](json-rpc.md).

## S

**Sandbox.** The isolation of the connector process, based on the Node.js permission model. The connector reports whether that model is active in the `sandbox.permission` field of its `initialize` result. See [security.md](security.md).

**Secret.** The value of a connection field of type `secret`. The host stores it; the connector obtains it through `host.secrets.get` or a connection draft, never through a connection view or the environment. See [host-services.md](host-services.md).

**Serial.** The positive integer of a feed that never goes backwards: `judgeCatalog` refuses a feed whose serial is lower than the last one accepted, and accepts the same serial again. See [feed.md](feed.md).

**Session.** The time between the start of a connector process and its end: `initialize`, then calls and streams, then `shutdown`. See [lifecycle.md](lifecycle.md).

## T

**Third-party connector.** A connector whose publisher is not the reserved `synaplug`. It may declare its own signed update feed in the manifest's `updates` field. See [feed.md](feed.md).

**Tool.** A function a model may call during a chat (`toolSchema`: name, description and input JSON Schema). Calls and their results travel as `tool_use` and `tool_result` content blocks. See [ai-chat.md](ai-chat.md).

**Turn.** In `design.mockup` since protocol 1.1, the provider's preparation for a host turn, opened with `mockup.openTurn` when the connector declares the `turn` feature. See [design-mockup.md](design-mockup.md).

## U

**Unspecified.** A point the code does not define. It is marked with a box and listed with the other open points. See [unspecified.md](unspecified.md).

**Usage.** The token counts of a chat call (`usageSchema`) and, since protocol 1.1, its measured price `priceUsd`. An absent usage or price is not zero. See [ai-chat.md](ai-chat.md).

## W

**Withdrawn version.** A feed version marked `withdrawn: true`. It is never offered; an installed withdrawn version is replaced by an update, by the previous version kept on disk, or the connector is disabled (`planUpdates`). See [feed.md](feed.md).
