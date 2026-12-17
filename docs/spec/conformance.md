# Conformance

This page explains how to check that a host or a connector implements the protocol: with the
generated JSON Schemas of `packages/protocol/schemas/` (for any language), with the zod schemas of
the `@synaplug/protocol` package (for TypeScript and JavaScript), with the frozen copies kept in
the repository, and with the behavior of the reference peer. It ends with two checklists, one for
a conformant connector and one for a conformant host, drawn from the other pages of this
specification.

Source: [`index.ts`](../../packages/protocol/src/index.ts),
[`protocol.ts`](../../packages/protocol/src/protocol.ts),
[`jsonRpc.ts`](../../packages/protocol/src/jsonRpc.ts),
[`rpcPeer.ts`](../../packages/protocol/src/rpcPeer.ts),
[`manifest.ts`](../../packages/protocol/src/manifest.ts),
[`permissions.ts`](../../packages/protocol/src/permissions.ts),
[`imageGeneration.ts`](../../packages/protocol/src/imageGeneration.ts),
[`mockup.ts`](../../packages/protocol/src/mockup.ts),
[`feed/index.ts`](../../packages/protocol/src/feed/index.ts). Generator:
[`scripts/build-schemas.ts`](../../packages/protocol/scripts/build-schemas.ts). Tests:
[`schemas.test.ts`](../../packages/protocol/test/schemas.test.ts),
[`protocolFreeze.test.ts`](../../packages/protocol/test/protocolFreeze.test.ts),
[`protocolCompat.test.ts`](../../packages/protocol/test/protocolCompat.test.ts).

Related pages: [versioning.md](versioning.md), [limits.md](limits.md), [security.md](security.md),
[json-rpc.md](json-rpc.md), [reference-peer.md](reference-peer.md).

In the code, "core" names the host and "plugin" names the connector (`CORE_REQUESTS`,
`PLUGIN_REQUESTS`). This page says "host" and "connector".

## What to validate against

| Artifact       | Where                                                                     | Use                                                                       | Exact?                                                                           |
| -------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Zod schemas    | `@synaplug/protocol`, `@synaplug/protocol/feed`                           | The reference. Use them directly from TypeScript or JavaScript.           | Yes.                                                                             |
| JSON Schemas   | `packages/protocol/schemas/`, published as `@synaplug/protocol/schemas/*` | Implementations in other languages.                                       | No: zod refinements are lost (see [below](#what-the-json-schemas-do-not-check)). |
| Frozen copies  | `packages/protocol/test/frozen/`                                          | Snapshots of protocol 1.0 and of the current protocol, used by the tests. | Same content as the JSON Schemas of the messages and the manifest.               |
| Reference peer | `RpcPeer` in `@synaplug/protocol`                                         | The behavior expected around the schemas (errors, cancellation, closing). | It is the behavior the tests exercise.                                           |

## The JSON Schema files

The three files are generated from the zod schemas by `scripts/build-schemas.ts` (`pnpm schemas`
builds the package and rewrites `schemas/`). They use JSON Schema draft 2020-12 and the
serialization of the freeze test: `z.toJSONSchema(schema, { unrepresentable: 'any', io: 'input' })`.
`schemas.test.ts` checks that the committed files are exactly what the current zod schemas
produce, that each one compiles under ajv in strict mode, that every method and notification is
present, and that the message and manifest schemas equal the frozen copy.

| File                                                                                     | Root                                  | Content                                                                       |
| ---------------------------------------------------------------------------------------- | ------------------------------------- | ----------------------------------------------------------------------------- |
| [`protocol-v1.2.schema.json`](../../packages/protocol/schemas/protocol-v1.2.schema.json) | No root schema: a `$defs` collection. | Every message of protocol 1 (API 1.2.0).                                      |
| [`manifest-v1.schema.json`](../../packages/protocol/schemas/manifest-v1.schema.json)     | The manifest (`synaplug/1`).          | One schema. Every object with fixed fields has `additionalProperties: false`. |
| [`catalog-v1.schema.json`](../../packages/protocol/schemas/catalog-v1.schema.json)       | A `catalog.json` feed (format `1`).   | One schema. Every object with fixed fields has `additionalProperties: false`. |

No message schema of `protocol-v1.2.schema.json` has `additionalProperties: false`: message
objects accept unknown fields, which is what lets an older peer ignore a new optional field.

The file names follow the versions: `protocol-v<major>.<minor>` from `SYNAPLUG_PROTOCOL_API`,
`manifest-v<n>` from `MANIFEST_FORMAT`, `catalog-v<n>` from `CATALOG_FORMAT`.

### `$defs` of `protocol-v1.2.schema.json`

| Key                                  | Content                                                                                                                                           |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `methods.hostRequests`               | `enum` of `CORE_REQUESTS`: requests from the host to the connector.                                                                               |
| `methods.hostNotifications`          | `enum` of `CORE_NOTIFICATIONS`: notifications from the host to the connector.                                                                     |
| `methods.connectorRequests`          | `enum` of `PLUGIN_REQUESTS`: requests from the connector to the host.                                                                             |
| `methods.connectorNotifications`     | `enum` of `PLUGIN_NOTIFICATIONS`: notifications from the connector to the host.                                                                   |
| `jsonrpc.request`                    | `rpcRequestSchema`: `jsonrpc`, `id`, `method`, optional `params`.                                                                                 |
| `jsonrpc.notification`               | `rpcNotificationSchema`: `jsonrpc`, `method`, optional `params`.                                                                                  |
| `jsonrpc.success`                    | `rpcSuccessSchema`: `jsonrpc`, `id`, `result`.                                                                                                    |
| `jsonrpc.failure`                    | `rpcFailureSchema`: `jsonrpc`, `id` (or `null`), `error` with `code`, `message` and optional `data`.                                              |
| `jsonrpc.errorCode`                  | `oneOf` of the codes of `RPC_ERRORS`, each with its name as `title`. Any integer is valid on the wire; this definition only names the known ones. |
| `providerErrorData`                  | `providerErrorDataSchema`: the `data` of a `PROVIDER_ERROR` (`-32001`).                                                                           |
| `<method>.params`, `<method>.result` | For each of the 22 requests (`CORE_REQUESTS` and `PLUGIN_REQUESTS`): the `params` and `result` schemas of `REQUEST_SCHEMAS`.                      |
| `<method>.params`                    | For each of the 6 notifications (`CORE_NOTIFICATIONS` and `PLUGIN_NOTIFICATIONS`): the `params` schema of `NOTIFICATION_SCHEMAS`.                 |

### Referencing a sub-schema

Each definition is reached with a JSON Pointer into `$defs`. A method name is a key as it is,
dots included; a `/` in a method name is written `~1` (RFC 6901), and a `~` would be written
`~0`:

| Definition                   | Reference                                                  |
| ---------------------------- | ---------------------------------------------------------- |
| `ai.chat` parameters         | `protocol-v1.2.schema.json#/$defs/ai.chat.params`          |
| `$/ping` result              | `protocol-v1.2.schema.json#/$defs/$~1ping.result`          |
| `$/cancelRequest` parameters | `protocol-v1.2.schema.json#/$defs/$~1cancelRequest.params` |
| JSON-RPC request envelope    | `protocol-v1.2.schema.json#/$defs/jsonrpc.request`         |

In a URI fragment, `$` may also be percent-encoded as `%24`. The definitions contain no `$ref`,
`$id` or nested `$defs` (the generator refuses them), so each one can be compiled on its own.

With ajv, as `schemas.test.ts` does:

```js
import { Ajv2020 } from 'ajv/dist/2020.js';
import protocol from '@synaplug/protocol/schemas/protocol-v1.2.schema.json' with { type: 'json' };

const ajv = new Ajv2020({ strict: true, validateFormats: false });
ajv.addSchema(protocol, 'protocol');
const cancelParams = ajv.getSchema('protocol#/$defs/$~1cancelRequest.params');
cancelParams({ id: 3 }); // true
cancelParams({}); // false
```

A message is checked in two steps, as the reference peer does: the envelope first
(`jsonrpc.request`, `jsonrpc.notification`, `jsonrpc.success` or `jsonrpc.failure`), then its
`params` against `<method>.params`, or its `result` against `<method>.result` of the method of
the request it answers. This notification passes `jsonrpc.notification`, and its `params` pass
`$/cancelRequest.params`:

```json
{ "jsonrpc": "2.0", "method": "$/cancelRequest", "params": { "id": 3 } }
```

### What the JSON Schemas do not check

The zod schemas remain the reference; the description of each file says so. The JSON Schemas
lose:

- **Bytes.** A `Uint8Array` field (`imageBytesSchema`: images of `ai.generateImage`,
  `ai.editImage` and the `design.mockup` methods) is the empty schema `{}`, which accepts anything.
  Its 25 MiB bound and the combined bounds of image lists are not expressed.
- **Omitted parameters.** `$/ping` and `shutdown` take no parameters: their zod schema is
  `z.undefined()`, so `params` MUST be omitted (`{}` or `null` fails `INVALID_PARAMS` in the
  reference peer). The JSON Schema of these `params` is `{}`, which accepts anything.
- **Refinements.** Serialized-size bounds, the key count of `extraSources`, the path, process and
  variable rules of the manifest and its permissions, the URL rule, the instant format and order,
  and the uniqueness checks of a catalog. The full list is in
  [limits.md](limits.md#bounds-that-the-json-schemas-do-not-carry).
- **Regular expression flags.** The image setting values are case-insensitive in zod and
  lowercase-only in the JSON Schema.

A JSON Schema validator is therefore a necessary check, not a sufficient one. An implementation
in another language has to add the checks above by hand.

> **Unspecified.** Byte fields are `Uint8Array` values: plain JSON has no byte type, and the
> protocol does not define how these fields are encoded on the wire. A JSON-only transport cannot
> carry the image methods as they are specified. See [transport.md](transport.md).

## The zod schemas

`@synaplug/protocol` exports a zod schema for every message part, under the names listed in
[overview.md](overview.md#the-npm-package-synaplugprotocol), and two tables that map each method
to its schemas:

- `REQUEST_SCHEMAS[method]` is `{ params, result }` for every request of `CORE_REQUESTS` and
  `PLUGIN_REQUESTS`;
- `NOTIFICATION_SCHEMAS[method]` is the `params` schema of every notification of
  `CORE_NOTIFICATIONS` and `PLUGIN_NOTIFICATIONS`.

`classifyRpcMessage(raw)` validates the envelope and returns the kind of message (`request`,
`notification`, `success`, `failure`) or `null`. The parameters or result are then checked with
`safeParse`:

```ts
import { REQUEST_SCHEMAS, classifyRpcMessage } from '@synaplug/protocol';

const message = classifyRpcMessage(raw);
if (message?.kind === 'request' && message.message.method === 'ai.chat') {
  const params = REQUEST_SCHEMAS['ai.chat'].params.safeParse(message.message.params);
}
```

Two properties of the zod schemas matter for conformance:

- message objects are `z.object`: an unknown key is dropped from the parsed value, not refused;
- the manifest, its permissions and the catalog are `z.strictObject`: an unknown key makes the
  whole document invalid.

`zod` is a peer dependency (`^4.3.4`); the package is tested with zod 4.6.

## The frozen copies

| File                                                                                         | Content                                                                 |
| -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| [`protocol-v1.0.frozen.json`](../../packages/protocol/test/frozen/protocol-v1.0.frozen.json) | Protocol API 1.0: an oracle of the compatibility test, never rewritten. |
| [`protocol-v1.1.frozen.json`](../../packages/protocol/test/frozen/protocol-v1.1.frozen.json) | Protocol API 1.1: an oracle of the compatibility test, never rewritten. |
| [`protocol-v1.frozen.json`](../../packages/protocol/test/frozen/protocol-v1.frozen.json)     | The current protocol, API 1.2: the reference of the freeze test.        |

All have the same structure: `protocol` (the protocol number), `methods` (the four lists,
`coreRequests`, `coreNotifications`, `pluginRequests`, `pluginNotifications`), `requests` (for each
method, `params` and `result` as JSON Schemas with their `$schema`), `notifications` (for each
notification, its `params` schema) and `manifest`. Each JSON Schema of the current copy, without
its `$schema` key, is the matching definition of `protocol-v1.2.schema.json`.

An implementation that targets several versions can validate what it sends against the older copies:
`protocolCompat.test.ts` does this with ajv for sample 1.1 and 1.2 messages. See
[versioning.md](versioning.md#what-the-test-checks).

> **Known limitation.** The frozen copies live under `test/` and are not part of the published
> npm package, whose `files` are `dist`, `schemas`, `README.md` and `LICENSE`. The 1.0 and
> 1.1 schemas are available from the repository only.

## Behavior around the schemas

The schemas say what a valid message is. The reference peer `RpcPeer` fixes what happens around
them; the tests in `rpcPeer.test.ts` exercise it. A peer in another language that behaves the same
way is interchangeable with it. See [reference-peer.md](reference-peer.md) for the full
description.

| Situation                                                                                 | Reference behavior                                                                                                            |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Received value is not a JSON-RPC 2.0 object (an array, a batch, a string, a bad envelope) | Protocol error; nothing is answered.                                                                                          |
| Received request for a method this side does not accept, or has no handler for            | Failure `METHOD_NOT_FOUND` (`-32601`).                                                                                        |
| Received request whose `params` fail the schema                                           | Failure `INVALID_PARAMS` (`-32602`).                                                                                          |
| Local handler returns a result that fails the schema                                      | Failure `INTERNAL_ERROR` (`-32603`).                                                                                          |
| Local handler throws a `RpcCallError`                                                     | Failure with its `code`, `message` and `data`.                                                                                |
| Local handler throws anything else                                                        | Failure `INTERNAL_ERROR`, message cut to 4,096 characters.                                                                    |
| Received `$/cancelRequest` for a request being served                                     | Its `AbortSignal` is triggered; if the handler then fails, the failure sent is `REQUEST_CANCELLED` (`-32800`).                |
| Own request aborted by the caller                                                         | Sends `$/cancelRequest { id }` and rejects at once with `REQUEST_CANCELLED`.                                                  |
| Received response to a cancelled or unknown request                                       | Ignored.                                                                                                                      |
| Received failure with `id: null`                                                          | Protocol error.                                                                                                               |
| Received result that fails the schema                                                     | Protocol error, and the call is rejected with `INVALID_REQUEST` (`-32600`).                                                   |
| Received notification this side does not accept, or with invalid `params`                 | Protocol error.                                                                                                               |
| Outgoing `params` that fail the schema                                                    | Rejected with `INVALID_PARAMS`; nothing is sent.                                                                              |
| Channel closed (`close(reason)`)                                                          | Pending calls are rejected with `INTERNAL_ERROR` and the reason; requests being served are aborted; later calls are rejected. |

The request `id`s of the reference peer are integers counting from 1, per peer.

A `$/ping` exchange, with the parameters omitted:

```json
{ "jsonrpc": "2.0", "id": 2, "method": "$/ping" }
```

```json
{ "jsonrpc": "2.0", "id": 2, "result": { "ok": true } }
```

> **Unspecified.** The texts of error messages are not normative: only the `code` (and the `data`
> of a `PROVIDER_ERROR`) carry meaning.

> **Unspecified.** Time limits (for `initialize`, `$/ping`, `shutdown`, `ai.chat` or any other
> call) are not defined: the reference peer has no timer, and a call's deadline is the caller's,
> through its `AbortSignal`.

## Checklist: conformant connector

Package and manifest ([manifest.md](manifest.md), [permissions.md](permissions.md)):

- [ ] The manifest passes `manifestSchema` (`manifest-v1.schema.json`, plus the refinements):
      `format` is `synaplug/1`, no unknown field at any level.
- [ ] `id` is `<publisher>.<name>`; a third-party connector does not use the publisher
      `synaplug` (`OFFICIAL_PUBLISHER`), reserved for connectors signed with the official key.
- [ ] `protocol` covers the protocol API version of the hosts it targets (for example `^1.1.0`),
      or the target hosts are listed in `products` with an `api` range that covers them.
- [ ] Each `capabilities` entry names a family and the exact version the target hosts serve
      (`ai.chat` 1, `design.mockup` 1); `features` are those of the family's grammar, and a
      `design.mockup` feature set passes `mockupCapabilitiesOf`.
- [ ] `entry.runtime` is `node`, and `entry.main` is one of the `files`.
- [ ] `files` lists every file of the package with its exact `sha256` and `size`; no two paths
      differ only by case.
- [ ] `permissions` declares only what is needed; no variable in `env` is reserved or named like a
      secret.
- [ ] If present, `updates` has an https URL to a public host name and the 32-byte Ed25519 key that
      signs the feed; the feed lists only this connector.

> **Known limitation.** Nothing checks that `publisher.id` equals the publisher part of `id`:
> `publisherOf` reads the publisher from `id` alone, and `manifestSchema` validates the two fields
> separately (see [manifest.md](manifest.md#identifier-and-publisher)).

Messages ([lifecycle.md](lifecycle.md), [json-rpc.md](json-rpc.md), [ai-chat.md](ai-chat.md),
[models.md](models.md), [images.md](images.md), [design-mockup.md](design-mockup.md),
[host-services.md](host-services.md)):

- [ ] Every message sent passes the envelope schema and the schema of its method.
- [ ] Every message received is validated; an invalid one is treated as a host fault.
- [ ] It answers `initialize` with the families it serves and their versions, its `sdkVersion`, and
      the observed `sandbox.permission`.
- [ ] It sends only `PLUGIN_REQUESTS` and `PLUGIN_NOTIFICATIONS`, and answers any request outside
      the methods it serves with `METHOD_NOT_FOUND`.
- [ ] `ai.delta` and `$/progress` cite the `id` of the request they belong to.
- [ ] On `$/cancelRequest`, it stops the request; the reference peer then answers
      `REQUEST_CANCELLED`.
- [ ] Provider failures are `PROVIDER_ERROR` with a valid `ProviderErrorData`; for
      `ai.generateImage` and `ai.editImage`, a moderation refusal is `kind: "INVALID_REQUEST"` with
      `providerCode: "content_policy_violation"`.
- [ ] It never makes up `usage`, `priceUsd` or a price: an unknown value is omitted.
- [ ] Capability origins of the 1.0 fields go in `sources`, the others in `extraSources`
      (`wireCapabilitySources`); no other key is put in `sources`.
- [ ] It implements `ai.generateImage` and `ai.editImage` only if it declares `image-generation`
      and `image-edit`, and the `design.mockup` 1.1 methods only with their flags.
- [ ] It answers `initialize` with `extendedReasoningEffort: true` only if it implements
      `ai.chatWithEffort`. It refuses a level that its current list does not give for the model and
      the connection with `INVALID_PARAMS`, before any inference, and forwards the others exactly.
- [ ] When the provider reports another level than the one requested, it fails with
      `kind: "INVALID_REQUEST"` and `providerCode: "reasoning_effort_mismatch"`. When it reports the
      requested level, it gives it in `reportedReasoningEffort`, and never fills that member in
      from the request.
- [ ] The `evidence` of a model holds only what it knows, never an estimate, and its `capabilities`
      deny what the evidence denies (`entryWithinEvidence`).
- [ ] It reads secrets with `host.secrets.get`, never from the environment, and does not log them.
- [ ] `$/ping` and `shutdown` are answered (`{ "ok": true }` and `null`).

## Checklist: conformant host

Installation and updates ([manifest.md](manifest.md), [permissions.md](permissions.md),
[feed.md](feed.md), [security.md](security.md)):

- [ ] It reads a manifest with the rules of `readManifest`: strict schema, `judgeCompatibility`
      against its own description (`ManifestProduct`), at least one family at the exact version it
      serves, unique paths, listed entry point.
- [ ] It computes the permission level (`permissionLevelOf`), asks for consent when `needsConsent`
      is true, and asks again when `consentCovers` is false for the new scope.
- [ ] It starts the connector in its own process, with the permissions applied as far as it can,
      an environment reduced to the declared variables, and its own data folder.
- [ ] It verifies every feed signature over the exact bytes before parsing, reads at most
      `CATALOG_MAX_BYTES` of its `catalog.json` (no limit is specified for a third-party feed or a
      `.sig` file, see [feed.md](feed.md#2-constants)), and applies `judgeCatalog` (serial,
      expiry) with the last serial it accepted.
- [ ] For a third-party connector, it reads `updates` with `readUpdateDeclaration`, pins the key at
      first installation, applies `judgeKeyContinuity` to every update package, and plans with
      `planThirdPartyUpdate`.
- [ ] It admits third-party URLs with `acceptThirdPartyUrl`, and refuses a host name any of whose
      resolved addresses is private or special (`isPrivateOrSpecialAddress`).
- [ ] It checks each downloaded package against `size` and `sha256`.

Messages ([lifecycle.md](lifecycle.md), [json-rpc.md](json-rpc.md),
[host-services.md](host-services.md), [ai-chat.md](ai-chat.md), [images.md](images.md),
[design-mockup.md](design-mockup.md)):

- [ ] It sends `initialize` with `protocol: 1` and `protocolVersion: "1.2.0"`.
- [ ] Every message sent passes its schema; every message received is validated, and an invalid
      one is treated as a connector fault.
- [ ] It sends only `CORE_REQUESTS` and `CORE_NOTIFICATIONS`, and answers any other request with
      `METHOD_NOT_FOUND`.
- [ ] Connection views carry no secret, only the names of the secret fields set (`secretsSet`).
- [ ] It answers `host.secrets.get` and `host.secrets.set` only for what the connector may access,
      and `HOST_REFUSED` otherwise. It does not serve `host.oauth.authorize`, which is reserved:
      a reference host peer with no handler answers `METHOD_NOT_FOUND`, and whether
      `NOT_IMPLEMENTED` is expected instead is not defined (see
      [host-services.md](host-services.md#hostoauthauthorize)).
- [ ] It calls `ai.generateImage` and `ai.editImage` only when the matching features are declared,
      and `mockup.extension` only with a declared name. For the other `design.mockup` methods the
      package states no such rule (see [design-mockup.md](design-mockup.md#overview)).
- [ ] It sends `ai.chatWithEffort` only to a connector that advertised it, for a level of the latest
      list of the current session (`effortLevelsOf`), and lists again after `connections.changed`. It
      surfaces a refusal, with no retry by `ai.chat` or with another level. It presents a level as
      confirmed only when `reportedReasoningEffort` equals it.
- [ ] When a model has `evidence`, it never fills a missing fact from the `capabilities`, and never
      shows a ceiling of the connector as a limit of the model
      ([models.md](models.md#reading-the-evidence)).
- [ ] It validates returned images (size, real format from the header, pixel count, decoding,
      re-encoding) and HTML before any use, treats `mockup.openTurn` texts as hints, and validates
      `mockup.extension` results against its own schema.
- [ ] It treats an absent price or usage as unknown, never as zero, unless the model declares
      `costPerCall: "none"` (`estimateChatCost` then returns `free`).
- [ ] It maps `ai.listModels` and `ai.probeModel` failures to connection states; the reference
      mapping is `connectionStateOfFailure` (see
      [models.md](models.md#connection-state-of-a-failure)).

## Running the package's own checks

From the repository root, with the pnpm version of `packageManager`:

| Command                                    | Checks                                                                                                     |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `pnpm build`                               | Compiles `src/` to `dist/`.                                                                                |
| `pnpm test`                                | Runs the test suite, including the freeze, compatibility, schema and purity tests.                         |
| `pnpm --filter @synaplug/protocol schemas` | Rebuilds the package and rewrites `schemas/` (needed after any schema change, or `schemas.test.ts` fails). |
| `SYNAPLUG_FREEZE=write pnpm test`          | Rewrites `test/frozen/protocol-v1.frozen.json` from the current schemas, for a compatible addition.        |
