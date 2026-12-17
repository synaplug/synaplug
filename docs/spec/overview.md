# Synaplug overview

Synaplug is an open standard for connectors. A connector is a separately packaged program that lets a host application reach an outside service, such as a language model provider or a mockup service. The host runs each connector in its own process and talks to it with JSON-RPC 2.0 messages whose shapes are fixed by this specification. This page explains the parts of the standard, the life of a session, the npm package that implements the schemas, and where each topic is specified in detail.

Source: [`index.ts`](../../packages/protocol/src/index.ts), [`protocol.ts`](../../packages/protocol/src/protocol.ts), [`jsonRpc.ts`](../../packages/protocol/src/jsonRpc.ts), [`rpcPeer.ts`](../../packages/protocol/src/rpcPeer.ts), [`manifest.ts`](../../packages/protocol/src/manifest.ts), [`permissions.ts`](../../packages/protocol/src/permissions.ts), [`imageGeneration.ts`](../../packages/protocol/src/imageGeneration.ts), [`mockup.ts`](../../packages/protocol/src/mockup.ts), [`pricing.ts`](../../packages/protocol/src/pricing.ts), [`feed/index.ts`](../../packages/protocol/src/feed/index.ts), [`feed/catalog.ts`](../../packages/protocol/src/feed/catalog.ts), [`feed/thirdPartyUpdates.ts`](../../packages/protocol/src/feed/thirdPartyUpdates.ts)

## What the standard is for

A host that supports Synaplug can load connectors written by anyone, without linking their code into its own. The standard fixes:

- the **package** and its **manifest** (format `synaplug/1`): who publishes the connector, which host versions and protocol versions it serves, which families it implements, which connection fields it needs, which permissions it asks for, and which files it ships;
- the **messages** exchanged between the host and the connector process: their direction, their parameters, their results, their errors and their limits;
- the **families**: groups of methods for one kind of service. Protocol 1.2 defines `ai.chat` version 1 (text models, with image generation as a model capability) and `design.mockup` version 1 (mockup providers);
- the **permissions** model: what a connector may touch outside its process, and when the user must consent;
- the **update feed** format (`catalog.json`), used to distribute connector versions.

The current protocol is major version `1` (`SYNAPLUG_PROTOCOL`), API version `1.2.0` (`SYNAPLUG_PROTOCOL_API`). See [versioning.md](versioning.md).

## Conventions of this specification

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are used as in RFC 2119 and RFC 8174, and only where the schemas or the reference implementation actually impose the rule.

Two kinds of boxes mark gaps:

- a box that starts with **Unspecified.** names a point the code does not define. An implementation cannot rely on any particular behavior there;
- a box that starts with **Known limitation.** describes a behavior that the schemas or the reference implementation fix today, but that is debatable. It is part of protocol 1.2 as frozen.

All such points are collected in [unspecified.md](unspecified.md).

### The `core` and `plugin` naming convention

Identifiers in the code keep their historical names: **`core`** means the **host**, and **`plugin`** means the **connector**. For example:

| Identifier                                                          | Meaning                                                         |
| ------------------------------------------------------------------- | --------------------------------------------------------------- |
| `CORE_REQUESTS`, `CoreRequestMethod`                                | Requests sent by the host to the connector.                     |
| `CORE_NOTIFICATIONS`                                                | Notifications sent by the host to the connector.                |
| `PLUGIN_REQUESTS`, `PluginRequestMethod`                            | Requests sent by the connector to the host.                     |
| `PLUGIN_NOTIFICATIONS`                                              | Notifications sent by the connector to the host.                |
| `MOCKUP_CORE_REQUESTS`                                              | The `design.mockup` requests, all sent by the host.             |
| `coreCapabilitiesSchema`, `CoreCapabilities`                        | The host's view of a model's capabilities, sent with `ai.chat`. |
| `PluginPermissions`                                                 | The permissions a connector declares.                           |
| `PluginCatalog`, `catalogPluginSchema`, `CatalogPlugin`, `pluginId` | A catalog, a connector entry in a catalog, a connector id.      |

The generated JSON Schema file uses the new words: `methods.hostRequests`, `methods.hostNotifications`, `methods.connectorRequests` and `methods.connectorNotifications` hold the same four lists. The rest of this specification says "host" and "connector" in prose and keeps the code names for identifiers.

A related word is **product**: the host application as it describes itself to the checks (`ManifestProduct`, `CatalogProduct`, the manifest field `products`, the `product` parameter of `initialize`).

## The two roles

### Host

The host is the application that installs, starts and calls connectors. It:

- reads and checks the manifest of a package against its own description (`ManifestProduct`: id, connector API version, families it serves with their versions, protocol version it serves);
- computes the permission level of the connector and asks the user for consent when needed;
- starts the connector process, sends `initialize`, then calls the family methods;
- holds the connections and their secrets, and answers the connector's `host.*` requests;
- validates every message it receives against the schemas.

### Connector

The connector is the program inside the package. It:

- answers `initialize`, `$/ping` and `shutdown`, plus the methods of the families it declares;
- talks to the outside service (the "provider") with the connection settings and secrets the host gives it;
- streams partial output with notifications (`ai.delta`, `$/progress`) and reports logs with `host.log`;
- never receives secrets other than through `host.secrets.get` or a connection draft.

Both sides use the same message schemas. The reference peer `RpcPeer` is symmetric: the same class serves the host and the connector, configured with the list of methods each side accepts. See [reference-peer.md](reference-peer.md).

## The package and its manifest

A connector is distributed as a package file. The update feeds in this specification point to such files with the extension `.synaplug` (for example `https://example.org/acme.llm/acme.llm-1.0.0.synaplug`), and give their size (at most `CATALOG_PACKAGE_MAX_BYTES`, 60 MiB) and SHA-256 digest.

> **Unspecified.** The container format of a package (archive type, layout, where the manifest file sits and what it is called) and the format of a package signature are not defined by the code. The code only states that connectors of the reserved publisher are "signed with the official key" (`OFFICIAL_PUBLISHER`), and that the manifest lists every file with its SHA-256 digest and size. How a host verifies those digests is not specified either.

The manifest is a JSON object read strictly: an unknown field, at any level, makes it invalid. Its top-level fields are:

| Field          | Type           | Required | Rule                                                                                       |
| -------------- | -------------- | -------- | ------------------------------------------------------------------------------------------ |
| `format`       | string         | yes      | The literal `"synaplug/1"` (`MANIFEST_FORMAT`).                                            |
| `id`           | string         | yes      | `<publisher>.<name>`, pattern `^[a-z0-9][a-z0-9-]{0,31}\.[a-z0-9][a-z0-9-]{0,47}$`.        |
| `version`      | string         | yes      | Semantic version, pattern `^(\d{1,6})\.(\d{1,6})\.(\d{1,6})(?:-([0-9A-Za-z.-]{1,64}))?$`.  |
| `publisher`    | object         | yes      | `id` (pattern `^[a-z0-9][a-z0-9-]{0,31}$`) and `name` (1 to 128 characters).               |
| `name`         | localized text | yes      | Map from a locale key (2 to 8 characters) to a string of at most 512 characters.           |
| `description`  | localized text | no       | Same shape as `name`.                                                                      |
| `protocol`     | string         | no       | Range of the protocol API served, pattern `^(\^\|~\|>=)?(\d{1,6})\.(\d{1,6})\.(\d{1,6})$`. |
| `products`     | object         | no       | Map from a host id (pattern `^[a-z][a-z0-9-]{0,31}$`) to `{ "api": <range> }`.             |
| `entry`        | object         | yes      | `runtime`: the literal `"node"`; `main`: a plain relative path (1 to 240 characters).      |
| `capabilities` | array          | yes      | 1 to 16 family declarations (`family`, `version`, optional `features`).                    |
| `connection`   | object         | yes      | `multiple` (boolean) and `fields` (at most 32 connection fields).                          |
| `permissions`  | object         | yes      | The permissions block, see [permissions.md](permissions.md).                               |
| `updates`      | object         | no       | Third-party update feed: `url` and `publicKey`, see [feed.md](feed.md).                    |
| `files`        | array          | yes      | 1 to 500 entries `{ path, sha256, size }`; `size` at most 50 MiB.                          |

Every field, bound and refusal reason is detailed in [manifest.md](manifest.md). A small manifest for a text model connector:

```json
{
  "format": "synaplug/1",
  "id": "acme.llm",
  "version": "1.0.0",
  "publisher": { "id": "acme", "name": "Acme" },
  "name": { "en": "Acme LLM" },
  "protocol": "^1.1.0",
  "entry": { "runtime": "node", "main": "dist/main.js" },
  "capabilities": [{ "family": "ai.chat", "version": 1, "features": ["image-generation"] }],
  "connection": {
    "multiple": true,
    "fields": [
      {
        "id": "baseUrl",
        "type": "url",
        "required": true,
        "label": { "en": "Base URL" },
        "default": "https://api.example.org"
      },
      { "id": "apiKey", "type": "secret", "required": true, "label": { "en": "API key" } }
    ]
  },
  "permissions": { "network": ["https://api.example.org"], "oauth": false, "storage": false },
  "files": [
    {
      "path": "dist/main.js",
      "sha256": "4f2c0f5d0b6a1e3c9d8b7a6f5e4d3c2b1a0f9e8d7c6b5a4f3e2d1c0b9a8f7e6d",
      "size": 18234
    }
  ]
}
```

`readManifest(raw, product)` reads a manifest for a given host and returns either the manifest and the families the host will use, or a refusal: `invalid` (with at most 20 issues), `product_not_listed`, `protocol_not_covered`, `api_not_covered`, `no_known_family`, `duplicate_file` (two `files` paths equal when compared in lower case) or `entry_not_listed` (`entry.main` is not one of the `files` paths).

> **Known limitation.** The `id` field has the form `<publisher>.<name>`, and `publisherOf` reads the publisher from it. `readManifest` does not check that this prefix equals `publisher.id`: a manifest with `"id": "acme.llm"` and `"publisher": { "id": "other", … }` is accepted.

## Families and capabilities

A **family** is a named, versioned set of methods. A family name matches `^[a-z][a-z0-9]*(?:\.[a-z][a-zA-Z0-9]*)+$` and has at most 64 characters; its version is a positive integer. The manifest field that lists families is called `capabilities`; each entry is a family declaration:

```json
{
  "family": "design.mockup",
  "version": 1,
  "features": ["output.image", "generate", "devices:DESKTOP,MOBILE"]
}
```

The host describes the families it serves as a map from name to version (`ManifestProduct.families`, for example `{ "ai.chat": 1, "design.mockup": 1 }`). `readManifest` keeps the declarations whose name and version match exactly, ignores the others, and refuses a manifest with no match (`no_known_family`).

Protocol 1.2 defines two families:

| Family                            | Version | Methods                                                                                                                                                                                                   | Page                                                                     |
| --------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `ai.chat`                         | 1       | `ai.listModels`, `ai.testConnection`, `ai.probeModel`, `ai.chat`; since 1.1 `ai.generateImage`, `ai.editImage`; since 1.2 `ai.chatWithEffort`                                                             | [ai-chat.md](ai-chat.md), [models.md](models.md), [images.md](images.md) |
| `design.mockup` (`MOCKUP_FAMILY`) | 1       | `mockup.generate`, `mockup.edit`, `mockup.applyDesignSystem`, `mockup.newRemoteProject`, `mockup.recover`; since 1.1 `mockup.openTurn`, `mockup.importImage`, `mockup.testConnection`, `mockup.extension` | [design-mockup.md](design-mockup.md)                                     |

The `features` of a declaration (at most 64 strings of at most 64 characters) say which optional parts of the family the connector serves:

- in `ai.chat`, `image-generation` enables `ai.generateImage` and `image-edit` enables `ai.editImage` (`AI_CHAT_IMAGE_FEATURES`). Image generation is a capability of an `ai.chat` model, not a separate family;
- in `design.mockup`, the features follow a grammar of flags (`output.html`, `generate`, `turn`…) and values (`devices:…`, `pixel-ratio:…`, `max-duration-ms:…`, `extension:<name>`), read by `mockupCapabilitiesOf`. An inconsistent set gets the family rejected.

> **Unspecified.** In `ai.chat`, the code gives no meaning to features other than `image-generation` and `image-edit`. Any other string of at most 64 characters is accepted and ignored.

Two more things are called capabilities, and must not be confused with family declarations:

- **model capabilities** (`ModelCapabilities`): what one model of an `ai.chat` connection can do (context window, tools, vision, reasoning, image generation, price…), returned by `ai.listModels` and `ai.probeModel`. Since 1.2, the `evidence` of a model tells what is known from what is estimated. See [models.md](models.md);
- **mockup capabilities** (`MockupCapabilities`): the structured reading of the `design.mockup` features. See [design-mockup.md](design-mockup.md).

## Connections and secrets

A **connection** is one configured account or endpoint of a connector, owned by the host. The manifest declares the fields a connection has (`connection.fields`, each with an `id`, a `type` among `text`, `secret`, `url`, `number`, `boolean`, a `required` flag, a localized `label` and an optional `default`), and whether the user may create several connections (`connection.multiple`).

The connector never sees a secret field in a connection description. It receives connections as `ConnectionView` objects: an `id`, a `name`, the values of the non-secret fields (`settings`) and the names of the secret fields that have a stored value (`secretsSet`). The host sends the list of connections in `initialize`, and again in the `connections.changed` notification when they change (whether that notification carries the complete list is not defined; see [lifecycle.md](lifecycle.md#connectionschanged)).

To read or write a secret, the connector calls the host:

- `host.secrets.get { connectionId, field }` returns `{ value }`, where `value` is a string or `null`;
- `host.secrets.set { connectionId, field, value }` returns `null`; a `null` value is allowed.

The error code `HOST_REFUSED` (`-32002`) is defined for a `host.*` request the host refuses, for example a request for a secret of another connection.

Before a connection is saved, the host can test it with `ai.testConnection`, passing a **connection draft**: the name, the non-secret settings and the secrets, for this single call only.

`host.oauth.authorize` is reserved, together with the `permissions.oauth` flag. The error code `NOT_IMPLEMENTED` (`-32003`) exists for "a method reserved by the protocol but not served yet (e.g. OAuth)".

Secrets never travel through the machine's environment: a connector may not ask to keep an environment variable whose name suggests a secret (`envNameRefusal` returns `secret_like`). See [host-services.md](host-services.md), [lifecycle.md](lifecycle.md) (connection view, `connections.changed`) and [permissions.md](permissions.md).

## Messages by direction

The protocol has 21 requests and 6 notifications. The lists below are exactly `CORE_REQUESTS`, `CORE_NOTIFICATIONS`, `PLUGIN_REQUESTS` and `PLUGIN_NOTIFICATIONS`; the schemas for each method are in `REQUEST_SCHEMAS` and `NOTIFICATION_SCHEMAS`.

| Direction        | Kind                                   | Methods                                                                                                                                                                                                                                                                                                                                                        |
| ---------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Host → connector | Requests (`CORE_REQUESTS`)             | `initialize`, `$/ping`, `shutdown`, `ai.listModels`, `ai.testConnection`, `ai.probeModel`, `ai.chat`, `ai.chatWithEffort`, `ai.generateImage`, `ai.editImage`, `mockup.generate`, `mockup.edit`, `mockup.applyDesignSystem`, `mockup.newRemoteProject`, `mockup.recover`, `mockup.openTurn`, `mockup.importImage`, `mockup.testConnection`, `mockup.extension` |
| Host → connector | Notifications (`CORE_NOTIFICATIONS`)   | `connections.changed`, `$/cancelRequest`                                                                                                                                                                                                                                                                                                                       |
| Connector → host | Requests (`PLUGIN_REQUESTS`)           | `host.secrets.get`, `host.secrets.set`, `host.oauth.authorize`                                                                                                                                                                                                                                                                                                 |
| Connector → host | Notifications (`PLUGIN_NOTIFICATIONS`) | `ai.delta`, `$/progress`, `host.log`, `host.netlog`                                                                                                                                                                                                                                                                                                            |

Every received message is validated: first the JSON-RPC envelope, then the parameters or the result against the schema of its method. A peer that receives an invalid message treats the other side as faulty. A request for a method the receiver does not accept gets `METHOD_NOT_FOUND` (`-32601`); a notification the receiver does not accept is a protocol error. See [json-rpc.md](json-rpc.md) and [reference-peer.md](reference-peer.md).

> **Known limitation.** `$/cancelRequest` is listed only as a host-to-connector notification. The reference peer, however, sends `$/cancelRequest` whenever any of its own requests is aborted, including a connector's `host.secrets.get`. A host peer configured with `PLUGIN_NOTIFICATIONS` as its accepted notifications then reports "notification not accepted: $/cancelRequest" as a protocol error.

## The life of a session

A session is the time between the start of a connector process and its end. The usual sequence is:

```mermaid
sequenceDiagram
    participant H as Host
    participant C as Connector
    Note over H,C: The host starts the connector process (see transport.md)
    H->>C: initialize (protocol, protocolVersion, product, locale, families, settings, connections)
    C-->>H: result (families, sdkVersion, sandbox)
    H->>C: $/ping
    C-->>H: result (ok: true)
    H-)C: connections.changed (connections)
    H->>C: ai.chat (id 7)
    C->>H: host.secrets.get (connectionId, field)
    H-->>C: result (value)
    C-)H: ai.delta (id 7, delta text)
    C-)H: $/progress (id 7, fraction)
    C-)H: host.log (level, code)
    C-->>H: result of id 7 (content, finishReason, usage)
    H->>C: ai.chat (id 8)
    H-)C: $/cancelRequest (id 8)
    C-->>H: error of id 8 (REQUEST_CANCELLED), ignored by the host
    H->>C: shutdown
    C-->>H: result (null)
    Note over H,C: The connector process ends (see lifecycle.md)
```

1. **Initialization.** The host sends `initialize`. Its parameters carry the protocol major number (the literal `1`), the protocol API version the host implements (`protocolVersion`, optional, `1.0.0` when absent), the host's own description (`product`: `id`, `api`, `version`), the user's `locale`, the names of the families the host serves, host `settings` and the current connections. The connector answers with the families it serves (name and version), the version of its runtime (`sdkVersion`) and what it observes about its sandbox (`sandbox.permission`: whether the Node.js permission model is active).
2. **Calls.** The host calls the family methods. Requests can overlap; each one has its own id.
3. **Streams.** While serving a request, the connector may send `ai.delta` (partial text or reasoning) and `$/progress` (message and fraction); both carry the `id` of the request they belong to. The reference peer gives the caller the id before the request is sent, so it can match these notifications.
4. **Cancellation.** The caller of a request may cancel it by sending `$/cancelRequest { id }`. In the reference peer, the cancelled call fails at once on the caller's side with `REQUEST_CANCELLED` (`-32800`), and the serving side's handler sees its abort signal fire. If the handler then fails, the serving side answers with `REQUEST_CANCELLED`; if it returns a result anyway, a success is sent. Either response arrives after the call was settled and is ignored.
5. **Shutdown.** The host sends `shutdown`, which has no parameters and returns `null`.

A session in messages, as JSON-RPC 2.0 objects. The host asks for initialization:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "initialize",
  "params": {
    "protocol": 1,
    "protocolVersion": "1.2.0",
    "product": { "id": "test-host", "api": "1.0.0", "version": "2.3.0" },
    "locale": "en-US",
    "families": ["ai.chat", "design.mockup"],
    "settings": {},
    "connections": [
      {
        "id": "c1",
        "name": "Acme (work)",
        "settings": { "baseUrl": "https://api.example.org" },
        "secretsSet": ["apiKey"]
      }
    ]
  }
}
```

The connector answers:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "families": [{ "family": "ai.chat", "version": 1 }],
    "sdkVersion": "0.4.0",
    "sandbox": { "permission": true }
  }
}
```

The host sends a chat request:

```json
{
  "jsonrpc": "2.0",
  "id": 7,
  "method": "ai.chat",
  "params": {
    "connectionId": "c1",
    "model": "acme-large",
    "request": {
      "systemPrompt": "You are a helpful assistant.",
      "messages": [{ "role": "user", "content": [{ "type": "text", "text": "Hello" }] }],
      "stream": true
    }
  }
}
```

The connector asks for the API key. Its request ids are its own, independent of the host's:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "host.secrets.get",
  "params": { "connectionId": "c1", "field": "apiKey" }
}
```

The host answers:

```json
{ "jsonrpc": "2.0", "id": 1, "result": { "value": "test-key-0000" } }
```

The connector streams a piece of the answer, tied to request `7`:

```json
{ "jsonrpc": "2.0", "method": "ai.delta", "params": { "id": 7, "type": "delta", "text": "Hel" } }
```

Then it returns the result:

```json
{
  "jsonrpc": "2.0",
  "id": 7,
  "result": {
    "content": [{ "type": "text", "text": "Hello! How can I help?" }],
    "finishReason": "stop",
    "usage": { "inputTokens": 12, "outputTokens": 7 }
  }
}
```

Finally the host shuts the connector down. `params` is omitted: the schema of `shutdown` (like that of `$/ping`) accepts no params at all, so `null` or `{}` would get `INVALID_PARAMS`.

```json
{ "jsonrpc": "2.0", "id": 9, "method": "shutdown" }
```

```json
{ "jsonrpc": "2.0", "id": 9, "result": null }
```

> **Unspecified.** The transport is not defined: how the host starts the process, which channel carries the messages (standard streams, an IPC channel, a socket), how messages are framed, and their character encoding. The reference peer receives and sends already decoded objects. See [transport.md](transport.md).

> **Unspecified.** Image bytes in `ai.generateImage`, `ai.editImage` and the `design.mockup` methods are `Uint8Array` values, never strings. Plain JSON has no byte type, and a `Uint8Array` passed through `JSON.stringify` and `JSON.parse` becomes an object that the schemas refuse. How these fields are encoded on the wire is not defined; the generated JSON Schema shows them as `{}`.

> **Unspecified.** The order of a session is not enforced: nothing says whether a request other than `initialize` may arrive before the `initialize` response, what a connector does with messages after `shutdown`, whether and how fast it must exit, or which time limits apply to start-up, `$/ping`, calls and shutdown. The reference peer has no timer; deadlines are the caller's choice. See [lifecycle.md](lifecycle.md).

> **Unspecified.** Version negotiation is not written as an algorithm: what a connector does when `protocolVersion` is absent or newer than its own, how it chooses the families of its `initialize` result from the names the host sends, and what the host does when a family it expected is missing from the result. The meaning of the `settings` record of `initialize` (keys of at most 128 characters, any values) is not defined either. See [lifecycle.md](lifecycle.md) and [versioning.md](versioning.md).

## Errors

Errors use the JSON-RPC 2.0 error object (`code`, `message` of at most 4,096 characters, optional `data`). The codes the protocol names are those of `RPC_ERRORS`:

| Name                | Code   | Meaning                                                               |
| ------------------- | ------ | --------------------------------------------------------------------- |
| `PARSE_ERROR`       | -32700 | JSON-RPC 2.0 parse error.                                             |
| `INVALID_REQUEST`   | -32600 | JSON-RPC 2.0 invalid request.                                         |
| `METHOD_NOT_FOUND`  | -32601 | Unknown or unserved method.                                           |
| `INVALID_PARAMS`    | -32602 | Parameters that fail the method's schema.                             |
| `INTERNAL_ERROR`    | -32603 | Internal error, or a closed channel in the reference peer.            |
| `REQUEST_CANCELLED` | -32800 | The call was cancelled by `$/cancelRequest`.                          |
| `PROVIDER_ERROR`    | -32001 | The provider refused or failed; `data` carries a `ProviderErrorData`. |
| `HOST_REFUSED`      | -32002 | A `host.*` request refused by the host.                               |
| `NOT_IMPLEMENTED`   | -32003 | A method reserved by the protocol but not served yet.                 |

Any integer is valid as a code on the wire. See [json-rpc.md](json-rpc.md) and, for provider error classes, [ai-chat.md](ai-chat.md).

## Versions and compatibility

- `SYNAPLUG_PROTOCOL` (`1`) is the protocol's major number. `initialize.protocol` MUST be exactly this value.
- `SYNAPLUG_PROTOCOL_API` (`"1.2.0"`) is the protocol API version. Its major follows `SYNAPLUG_PROTOCOL`; its minor grows with every compatible addition.
- A manifest states the protocol API range it serves in `protocol`; that range alone decides compatibility. A host listed in `products` narrows it with its own API range. Without `protocol`, the host must be listed (the 1.0 rule). Ranges are exact (`1.1.0`), caret (`^1.1.0`), tilde (`~1.1.0`) or minimum (`>=1.1.0`), as computed by `rangeCovers`.
- An older peer validates every message against its own schemas. A compatible addition can therefore only be an optional field or a new request method (an older peer answers `METHOD_NOT_FOUND`), never a new value in a closed list nor a new required field. The schemas of 1.0, 1.1 and 1.2 are kept as frozen copies that the tests compare against.

> **Known limitation.** The compatibility rule covers new requests, not new notifications: a peer treats a notification it does not accept as a protocol error, so adding a notification would break an older peer.

See [versioning.md](versioning.md).

## Isolation and permissions

The manifest's `permissions` block declares what the connector needs beyond its process: `network` origins (plus `loopback`), `files` (absolute paths or paths under `~/`, `read` or `read-write`), `processes` (executable names or paths), `env` (environment variables to keep), and the flags `oauth` (reserved) and `storage` (informational only since 1.1: a connector always gets its own data folder).

The level is computed, never declared (`permissionLevelOf`): `isolated` (no file and no process permission; `network`, `env`, `oauth` and `storage` do not change the level), `files` (at least one file permission) or `unsandboxed` (at least one process permission). The user's consent is needed as soon as a file, process or environment permission is declared (`needsConsent`), and again when the declared scope grows (`consentCovers`).

> **Known limitation.** Network permissions are shown to the user but not filtered in protocol 1. Declaring any process permission takes the connector out of the sandbox, because the Node.js permission model allows child processes all or nothing.

See [permissions.md](permissions.md) and [security.md](security.md).

## Distribution and updates

Connector versions are distributed through signed update feeds in the `catalog.json` format: a strict JSON document with a `serial` that never goes backwards, a publication and expiry instant, and for each connector its versions with their protocol range, families, package size, SHA-256 digest, URL and `withdrawn` flag. The detached Ed25519 signature (`catalog.json.sig`, or `<url>.sig` for a third-party feed) is verified over the exact bytes of the file before it is parsed.

- Connectors of the reserved publisher `synaplug` (`OFFICIAL_PUBLISHER`) follow the official catalog, whose address the host supplies.
- A third-party connector may declare its own feed in the manifest's `updates` field, with the Ed25519 public key that signs it. The key is pinned at first installation, and the feed may list only that connector.

`planUpdates` and `planThirdPartyUpdate` turn a verified feed into an update plan (update, rollback to the previous version kept on disk, or disable). See [feed.md](feed.md).

## The npm package `@synaplug/protocol`

The reference schemas and helpers are published as the npm package `@synaplug/protocol`, version `1.2.0`, MIT licensed. It is an ES module package for Node.js 22 or later, with `zod` (`^4.3.4`) as its only peer dependency. Every source module is pure: it imports only `zod` and its sibling files, and calls no environment API (no file system, network, clock or process access). The main entry point never imports the feed entry point.

| Export path                       | Contents                                                                                                                                     |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `@synaplug/protocol`              | The protocol: JSON-RPC envelope, message schemas, reference peer, manifest, permissions, image generation, `design.mockup`, cost estimation. |
| `@synaplug/protocol/feed`         | Update feeds: the `catalog.json` format, its reading and decision rules, third-party updates.                                                |
| `@synaplug/protocol/schemas/*`    | Generated JSON Schema files (draft 2020-12), for implementations in other languages.                                                         |
| `@synaplug/protocol/package.json` | The package manifest.                                                                                                                        |

### Main entry point: `@synaplug/protocol`

Many schemas come with a TypeScript type inferred from them (`z.infer`), for example `ChatRequest` for `chatRequestSchema`; they are listed after the table.

| Module                                                                 | Runtime exports                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Page                                                                                                                                         |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| [`jsonRpc.ts`](../../packages/protocol/src/jsonRpc.ts)                 | `JSON_RPC_VERSION`, `RPC_ERRORS`, `rpcIdSchema`, `rpcErrorSchema`, `rpcRequestSchema`, `rpcNotificationSchema`, `rpcSuccessSchema`, `rpcFailureSchema`, `classifyRpcMessage`, `rpcRequest`, `rpcNotification`, `rpcSuccess`, `rpcFailure`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | [json-rpc.md](json-rpc.md)                                                                                                                   |
| [`protocol.ts`](../../packages/protocol/src/protocol.ts)               | Versions: `SYNAPLUG_PROTOCOL`, `SYNAPLUG_PROTOCOL_API`. Method lists and tables: `CORE_REQUESTS`, `CORE_NOTIFICATIONS`, `PLUGIN_REQUESTS`, `PLUGIN_NOTIFICATIONS`, `REQUEST_SCHEMAS`, `NOTIFICATION_SCHEMAS`. Limits: `PROTOCOL_LIMITS`. Base messages: `connectionViewSchema`, `initializeParamsSchema`, `initializeResultSchema`, `connectionsChangedParamsSchema`, `cancelRequestParamsSchema`, `pingResultSchema`, `progressParamsSchema`, `secretsGetParamsSchema`, `secretsGetResultSchema`, `secretsSetParamsSchema`, `oauthAuthorizeParamsSchema`, `LOG_LEVELS`, `hostLogParamsSchema`, `hostNetlogParamsSchema`, `localizedTextSchema`. `ai.chat`: `contentBlockSchema`, `chatMessageSchema`, `toolSchema`, `toolChoiceSchema`, `chatRequestSchema`, `usageSchema`, `chatResultSchema`, `deltaParamsSchema`, `chatParamsSchema`, `effortIdentifierSchema`, `chatWithEffortParamsSchema`, `chatWithEffortResultSchema`, `modelEvidenceSchema`, `PROVIDER_ERROR_KINDS`, `providerErrorDataSchema`. Models: `modelPricingSchema`, `COST_PER_CALL`, `modelCapabilitiesSchema`, `CAPABILITY_ORIGINS`, `SOURCED_CAPABILITY_FIELDS_V1`, `SOURCED_CAPABILITY_FIELDS`, `CAPABILITY_SOURCES`, `capabilitySourcesSchema`, `extraCapabilitySourcesSchema`, `capabilitySourcesOf`, `wireCapabilitySources`, `coreCapabilitiesSchema`, `modelEntrySchema`, `listModelsParamsSchema`, `listModelsResultSchema`, `CONNECTION_STATES`, `connectionDraftSchema`, `testConnectionParamsSchema`, `testConnectionResultSchema`, `PROBE_VERDICTS`, `probeObservedSchema`, `probeModelParamsSchema`, `probeModelResultSchema`, `connectionStateOfFailure` | [lifecycle.md](lifecycle.md), [host-services.md](host-services.md), [ai-chat.md](ai-chat.md), [models.md](models.md), [limits.md](limits.md) |
| [`imageGeneration.ts`](../../packages/protocol/src/imageGeneration.ts) | `AI_CHAT_IMAGE_FEATURES`, `IMAGE_GENERATION_LIMITS`, `imagePriceSchema`, `imageGenerationCapabilitySchema`, `generateImageParamsSchema`, `editImageParamsSchema`, `generatedImageSchema`, `imageUsageSchema`, `generateImageResultSchema`, `IMAGE_REQUEST_SCHEMAS`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | [images.md](images.md)                                                                                                                       |
| [`modelEvidence.ts`](../../packages/protocol/src/modelEvidence.ts)     | Reading what a connector knows about a model (protocol 1.2): `evidenceSupport`, `evidenceLimit`, `evidenceWithFindings`, `effortLevelsOf`, `entryWithinEvidence`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| [`mockup.ts`](../../packages/protocol/src/mockup.ts)                   | `MOCKUP_FAMILY`, `MOCKUP_LIMITS`, `MOCKUP_DEVICES`, `MOCKUP_EXTENSION_NAME`, `mockupCapabilitiesOf`, `remoteRefSchema`, `imageBytesSchema`, `mockupFilesSchema`, `MOCKUP_FAILURE_KINDS`, `mockupOutcomeSchema`, `mockupRequestSchema`, `mockupGenerateParamsSchema`, `mockupEditParamsSchema`, `mockupApplyDesignSystemParamsSchema`, `mockupRefResultSchema`, `mockupNewRemoteProjectParamsSchema`, `mockupRecoverParamsSchema`, `mockupRecoverResultSchema`, `mockupOpenTurnParamsSchema`, `mockupOpenTurnResultSchema`, `mockupImportImageParamsSchema`, `mockupImportImageResultSchema`, `MOCKUP_CONNECTION_STATES`, `mockupTestConnectionParamsSchema`, `mockupTestConnectionResultSchema`, `mockupExtensionParamsSchema`, `mockupExtensionResultSchema`, `MOCKUP_REQUEST_SCHEMAS`, `MOCKUP_CORE_REQUESTS`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | [design-mockup.md](design-mockup.md)                                                                                                         |
| [`manifest.ts`](../../packages/protocol/src/manifest.ts)               | `MANIFEST_FORMAT`, `OFFICIAL_PUBLISHER`, `connectionFieldSchema`, `capabilityDeclarationSchema`, `updateDeclarationSchema`, `manifestSchema`, `rangeCovers`, `isNewerVersion`, `judgeCompatibility`, `readManifest`, `publisherOf`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | [manifest.md](manifest.md), [versioning.md](versioning.md)                                                                                   |
| [`permissions.ts`](../../packages/protocol/src/permissions.ts)         | `LOOPBACK_PERMISSION`, `FILE_ACCESS`, `PERMISSION_LEVELS`, `PERMISSION_LIMITS`, `hasPathMetacharacter`, `declaredPathRefusal`, `envNameRefusal`, `filePermissionSchema`, `permissionsSchema`, `permissionLevelOf`, `consentScopeOf`, `isEmptyScope`, `needsConsent`, `consentCovers`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | [permissions.md](permissions.md)                                                                                                             |
| [`pricing.ts`](../../packages/protocol/src/pricing.ts)                 | `estimateChatCost`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | [pricing.md](pricing.md)                                                                                                                     |
| [`rpcPeer.ts`](../../packages/protocol/src/rpcPeer.ts)                 | `RpcPeer`, `RpcCallError`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | [reference-peer.md](reference-peer.md)                                                                                                       |

Types inferred from schemas: `RpcId`, `RpcError`, `RpcRequest`, `RpcNotification`, `ConnectionView`, `InitializeParams`, `InitializeResult`, `HostLogParams`, `HostNetlogParams`, `ContentBlock`, `ChatMessage`, `ChatRequest`, `ChatResult`, `DeltaParams`, `ProviderErrorData`, `ModelPricing`, `ModelCapabilities`, `CoreCapabilities`, `ChatParams`, `ModelEntry`, `ListModelsResult`, `ConnectionDraft`, `TestConnectionResult`, `ProbeObserved`, `ProbeModelResult`, `ImageGenerationCapability`, `GenerateImageParams`, `EditImageParams`, `GenerateImageResult`, `RemoteRef`, `MockupFiles`, `MockupOutcome`, `MockupRequest`, `MockupGenerateParams`, `MockupEditParams`, `MockupApplyDesignSystemParams`, `MockupRefResult`, `MockupNewRemoteProjectParams`, `MockupRecoverParams`, `MockupRecoverResult`, `MockupOpenTurnParams`, `MockupOpenTurnResult`, `MockupImportImageParams`, `MockupImportImageResult`, `MockupTestConnectionResult`, `MockupExtensionParams`, `MockupExtensionResult`, `SynaplugManifest`, `FilePermission`, `PluginPermissions`.

Other type-only exports of the main entry point: `RpcMessage`, `CoreRequestMethod`, `PluginRequestMethod`, `RequestMethod`, `NotificationMethod`, `ParamsOf`, `ResultOf`, `NotificationParamsOf`, `ProviderErrorKind`, `ConnectionState`, `SourcedCapabilityField`, `CapabilitySource`, `CapabilitySources`, `ManifestRefusal`, `ManifestVerdict`, `ManifestProduct`, `CompatibilityVerdict`, `FileAccess`, `PermissionLevel`, `DeclaredPathRefusal`, `ConsentScope`, `MockupDevice`, `MockupCapabilities`, `MockupCapabilitiesVerdict`, `MockupFailureKind`, `TokenCounts`, `CostEstimate`, `RequestHandler`, `NotificationHandler`, `RpcPeerOptions`.

### Feed entry point: `@synaplug/protocol/feed`

| Module                                                                               | Runtime exports                                                                                                                                                                                                                                                                                                                                                                                                                                             | Page               |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| [`feed/catalog.ts`](../../packages/protocol/src/feed/catalog.ts)                     | `CATALOG_FILE_NAME`, `CATALOG_SIGNATURE_FILE_NAME`, `CATALOG_FORMAT`, `CATALOG_MAX_BYTES`, `CATALOG_VALIDITY_DAYS`, `CATALOG_PACKAGE_MAX_BYTES`, `isoInstantMs`, `catalogVersionSchema`, `catalogPluginSchema`, `catalogSchema`, `catalogUrlKind`, `acceptUrl`, `isPrivateOrSpecialAddress`, `isForbiddenThirdPartyHost`, `acceptThirdPartyUrl`, `readCatalog`, `judgeCatalog`, `servesProduct`, `installableOffers`, `planUpdates`, `isWithdrawnInCatalog` | [feed.md](feed.md) |
| [`feed/thirdPartyUpdates.ts`](../../packages/protocol/src/feed/thirdPartyUpdates.ts) | `readUpdateDeclaration`, `feedSignatureUrl`, `judgeKeyContinuity`, `planThirdPartyUpdate`                                                                                                                                                                                                                                                                                                                                                                   | [feed.md](feed.md) |

Type-only exports of the feed entry point: `CatalogVersion`, `CatalogPlugin`, `PluginCatalog` (inferred from the catalog schemas), `UpdateDeclaration` (inferred from `updateDeclarationSchema`, which the main entry point exports), `CatalogReading`, `CatalogRefusal`, `CatalogProduct`, `CatalogOffer`, `InstalledForUpdate`, `WithdrawnFallback`, `UpdateAction`, `UpdatePlan`, `PlanInput`, `DeclarationReading`, `KeyContinuity`, `FeedScopeRefusal`.

### Generated JSON Schemas

The `schemas/` folder holds three files generated from the zod schemas. The zod schemas remain the reference: their refinements (for example the path rules or the total size of images) cannot be expressed in JSON Schema.

| File                                                                                     | Contents                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`protocol-v1.2.schema.json`](../../packages/protocol/schemas/protocol-v1.2.schema.json) | Under `$defs`: `<method>.params` and `<method>.result` for every request, `<method>.params` for every notification, the four method lists (`methods.*`), the envelope (`jsonrpc.*`), the error codes (`jsonrpc.errorCode`) and `providerErrorData`. A `/` in a method name is written `~1` in a JSON Pointer (`#/$defs/$~1ping.result`). |
| [`manifest-v1.schema.json`](../../packages/protocol/schemas/manifest-v1.schema.json)     | The `synaplug/1` manifest.                                                                                                                                                                                                                                                                                                               |
| [`catalog-v1.schema.json`](../../packages/protocol/schemas/catalog-v1.schema.json)       | The update feed format (`catalog.json`, format `1`).                                                                                                                                                                                                                                                                                     |

## Map of the specification

| Page                                   | Topic                                                                                                                                                                                                         |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [overview.md](overview.md)             | This page: the parts of the standard and how they fit.                                                                                                                                                        |
| [glossary.md](glossary.md)             | Definitions of the terms used across the specification.                                                                                                                                                       |
| [json-rpc.md](json-rpc.md)             | The JSON-RPC 2.0 envelope, message classification, ids and error codes.                                                                                                                                       |
| [reference-peer.md](reference-peer.md) | `RpcPeer`: validation, correlation, cancellation and closing in the reference implementation.                                                                                                                 |
| [transport.md](transport.md)           | How messages travel between the host and the connector process.                                                                                                                                               |
| [lifecycle.md](lifecycle.md)           | The life of a session and its base messages: `initialize`, version negotiation, the connection view, `connections.changed`, `$/ping`, `shutdown`, `$/cancelRequest`, `$/progress`, `host.log`, `host.netlog`. |
| [host-services.md](host-services.md)   | Requests served by the host: `host.secrets.get`, `host.secrets.set`, `host.oauth.authorize`.                                                                                                                  |
| [ai-chat.md](ai-chat.md)               | The `ai.chat` family: chat requests, explicit reasoning effort, content blocks, streaming, provider errors.                                                                                                   |
| [models.md](models.md)                 | Model lists, model capabilities and their sources, connection tests and probes.                                                                                                                               |
| [images.md](images.md)                 | Image generation and editing in `ai.chat` (protocol 1.1).                                                                                                                                                     |
| [design-mockup.md](design-mockup.md)   | The `design.mockup` family: features, requests, outcomes, protocol 1.1 additions.                                                                                                                             |
| [manifest.md](manifest.md)             | The `synaplug/1` manifest and how a host reads it.                                                                                                                                                            |
| [permissions.md](permissions.md)       | Declared permissions, computed level and user consent.                                                                                                                                                        |
| [pricing.md](pricing.md)               | Declared prices, measured prices and cost estimation.                                                                                                                                                         |
| [feed.md](feed.md)                     | The signed `catalog.json` feed, update plans and third-party updates.                                                                                                                                         |
| [versioning.md](versioning.md)         | Protocol numbers, API ranges, compatibility rules and frozen copies.                                                                                                                                          |
| [limits.md](limits.md)                 | Every size and count limit of the protocol.                                                                                                                                                                   |
| [security.md](security.md)             | The trust model: sandbox, secrets, signatures, URLs.                                                                                                                                                          |
| [conformance.md](conformance.md)       | What a conforming host and a conforming connector must do.                                                                                                                                                    |
| [unspecified.md](unspecified.md)       | Every unspecified point and known limitation, in one place.                                                                                                                                                   |
