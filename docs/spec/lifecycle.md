# Lifecycle and base messages

This page specifies the messages every Synaplug host and connector exchange
regardless of the families they serve: the `initialize` handshake and the
version and family information it carries, the connection view and
`connections.changed`, the liveness check `$/ping`, `shutdown`, cancellation
with `$/cancelRequest`, progress reports with `$/progress`, and the two
diagnostic notifications `host.log` and `host.netlog`. It also lists the
errors the reference peer produces for any request, since every method below
relies on them.

Source: [`protocol.ts`](../../packages/protocol/src/protocol.ts),
[`rpcPeer.ts`](../../packages/protocol/src/rpcPeer.ts),
[`jsonRpc.ts`](../../packages/protocol/src/jsonRpc.ts),
[`manifest.ts`](../../packages/protocol/src/manifest.ts)

## Terminology and directions

The code names the two peers after their roles in the reference
implementation: **core** is the host (the application that runs connectors)
and **plugin** is the connector. The identifiers keep these names
(`CORE_REQUESTS`, `PLUGIN_REQUESTS`…); the prose of this specification says
"host" and "connector".

The four method lists of `protocol.ts` are the only declaration of direction:

| List                   | Direction         | Kind         | Base methods on this page                                   |
| ---------------------- | ----------------- | ------------ | ----------------------------------------------------------- |
| `CORE_REQUESTS`        | host to connector | request      | `initialize`, `$/ping`, `shutdown`                          |
| `CORE_NOTIFICATIONS`   | host to connector | notification | `connections.changed`, `$/cancelRequest`                    |
| `PLUGIN_REQUESTS`      | connector to host | request      | none (all three are on [Host services](./host-services.md)) |
| `PLUGIN_NOTIFICATIONS` | connector to host | notification | `$/progress`, `host.log`, `host.netlog`                     |

The other entries of these lists (`ai.*`, `mockup.*`, `ai.delta`) belong to
the families and are specified with them. The types `CoreRequestMethod` and
`PluginRequestMethod` are the unions of `CORE_REQUESTS` and `PLUGIN_REQUESTS`.

The schemas of every method are in two tables: `REQUEST_SCHEMAS` (params and
result of each request) and `NOTIFICATION_SCHEMAS` (params of each
notification). The generated JSON Schema file
[`protocol-v1.2.schema.json`](../../packages/protocol/schemas/protocol-v1.2.schema.json)
holds the same shapes under `$defs`, as `<method>.params` and
`<method>.result`.

## Conventions of the field tables

- "Required" is the zod schema's view: an optional field may be omitted.
- No field on this page has a default value in the schema. When the code
  gives a meaning to an absent field, the table says so.
- Lengths are those zod checks: a number of characters, counted in Unicode
  code points, not in bytes (see [Units](./limits.md#units)).
- "integer" is a JSON number with no fractional part, within the safe integer
  range (−2^53 + 1 to 2^53 − 1).
- Objects are not closed. The reference peer parses with zod's default object
  mode, which accepts and drops unknown fields, and the JSON Schemas carry no
  `additionalProperties: false`. This is what lets a peer that knows 1.0 accept
  1.1 messages (see [Version negotiation](#version-negotiation)).

## Validation and errors common to every request

The reference peer (`RpcPeer`) is the same on both sides. It is configured
with `RpcPeerOptions.accepts`: the requests and notifications it may
**receive**. A host accepts `PLUGIN_REQUESTS` and `PLUGIN_NOTIFICATIONS`; a
connector accepts `CORE_REQUESTS` and `CORE_NOTIFICATIONS`. It validates the
params of every outgoing request, the result of every handler, and every
incoming message against the schemas above. It does not validate outgoing
notifications: an invalid one is detected by the receiver.

Each peer numbers its own requests with integers from 1. Identifiers are
scoped to the sender: a host request and a connector request may carry the
same `id`.

Errors returned for a request (codes from `RPC_ERRORS`):

| Situation                                               | Code                              | Produced by                                                        |
| ------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------ |
| The method is not in the receiver's accepted list       | `METHOD_NOT_FOUND` (−32601)       | receiver (`unknown method: <m>`)                                   |
| The method is accepted but no handler is registered     | `METHOD_NOT_FOUND` (−32601)       | receiver (`method not served: <m>`)                                |
| The params fail the method's params schema              | `INVALID_PARAMS` (−32602)         | receiver; the sender's peer also refuses locally and sends nothing |
| The handler's result fails the method's result schema   | `INTERNAL_ERROR` (−32603)         | receiver (`result out of contract for <m>`)                        |
| The handler throws an `RpcCallError`                    | its own `code`, `message`, `data` | receiver, relayed unchanged                                        |
| The handler throws anything else                        | `INTERNAL_ERROR` (−32603)         | receiver, message cut to 4,096 characters                          |
| The handler fails after its request was cancelled       | `REQUEST_CANCELLED` (−32800)      | receiver (`cancelled`)                                             |
| The caller's `AbortSignal` fires                        | `REQUEST_CANCELLED` (−32800)      | caller, locally (see [`$/cancelRequest`](#cancelrequest))          |
| The peer is closed (`close(reason)`), or sending throws | `INTERNAL_ERROR` (−32603)         | caller, locally (the close reason, or `channel closed`)            |
| A received result fails the result schema               | `INVALID_REQUEST` (−32600)        | caller, locally, after a protocol error                            |

The other codes of `RPC_ERRORS` are `PARSE_ERROR` (−32700), never emitted by
the reference peer on its own (it receives already-decoded messages; like any
code, it is relayed when a handler throws an `RpcCallError` that carries it),
`PROVIDER_ERROR` (−32001, for the families), and `HOST_REFUSED` (−32002) and
`NOT_IMPLEMENTED` (−32003), described on [Host services](./host-services.md).
The message texts quoted above are those of the reference peer; the envelope
schema only bounds `error.message` to 4,096 characters. The envelope itself is
specified on [JSON-RPC envelope](./json-rpc.md), and the reference peer on
[Reference peer](./reference-peer.md).

The reference peer also reports **protocol errors** through
`onProtocolError`, without answering: a message that is not a valid JSON-RPC
2.0 object (batches, that is arrays, are rejected), a notification outside the
accepted list, a notification whose params fail its schema, an invalid
`$/cancelRequest`, an error response whose `id` is `null`, and a result that
fails its schema. In the words of `rpcPeer.ts`, the receiving peer then
"treats the other one as faulty". An accepted notification with no registered
handler is dropped silently. A response whose `id` matches no pending call
(for example a late response to a cancelled call) is ignored.

> **Unspecified.** What a host does with a faulty connector (stop it, restart
> it, report it) is not defined. The reference peer only calls
> `onProtocolError`.

> **Known limitation.** A received result that fails its schema is rejected
> locally with `INVALID_REQUEST` (−32600), a code JSON-RPC 2.0 reserves for
> an invalid request object.

> **Known limitation.** An `RpcCallError` thrown by a handler is relayed
> without truncating its message. A message longer than 4,096 characters makes
> the error response invalid for the other peer: that peer reports
> `invalid JSON-RPC message` as a protocol error, and the call stays pending
> until the caller aborts it or closes the peer.

> **Known limitation.** A notification the receiver does not accept is a
> protocol error, which is stricter than JSON-RPC 2.0. The compatibility rule
> of `protocol.ts` (an addition is an optional field or a new method) only
> holds for requests, which an older peer answers with `METHOD_NOT_FOUND`: a
> new notification would be a fault for an older peer.

## Session sequence

The code fixes the messages, not their order. The expected course, as the
method lists describe it, is:

1. the host starts the connector and sends `initialize`;
2. the host sends family requests, `$/ping`, `connections.changed` and
   `$/cancelRequest` as needed; the connector sends `host.*` requests and
   notifications;
3. the host sends `shutdown`.

> **Unspecified.** Nothing states that `initialize` comes first or only once,
> whether other requests may be sent before its response, what either side
> does with messages after `shutdown`, or whether the connector process must
> exit and within what delay. No timeout is defined for any request: the
> reference peer has no timer, and a call's deadline is the caller's
> `AbortSignal`. How the host starts the process and carries the messages
> (transport, framing, encoding) is outside the schemas of this page; see
> [Transport](./transport.md).

## `initialize`

| Direction         | Kind    | Params                   | Result                   |
| ----------------- | ------- | ------------------------ | ------------------------ |
| host to connector | request | `initializeParamsSchema` | `initializeResultSchema` |

The host introduces itself and hands over the connector's connections; the
connector answers with the families it serves and what it observes about its
sandbox. Types: `InitializeParams`, `InitializeResult`.

### Params

| Field             | Type                                              | Required | Constraints and meaning                                                                                                                                  |
| ----------------- | ------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `protocol`        | number                                            | yes      | Constant `1` (`SYNAPLUG_PROTOCOL`), the protocol major. Any other value fails the schema.                                                                |
| `protocolVersion` | string                                            | no       | Pattern `^\d{1,6}\.\d{1,6}\.\d{1,6}$` (no prerelease or build suffix). The protocol API version the host implements. Added in 1.1; when absent, `1.0.0`. |
| `product`         | object                                            | yes      | The host application; see below.                                                                                                                         |
| `locale`          | string                                            | yes      | 2 to 16 characters.                                                                                                                                      |
| `families`        | array of string                                   | yes      | At most 16 items, each at most 64 characters.                                                                                                            |
| `settings`        | object                                            | yes      | Keys at most 128 characters; values are any JSON value (`unknown`).                                                                                      |
| `connections`     | array of [connection views](#the-connection-view) | yes      | At most 256 items.                                                                                                                                       |

`product`:

| Field     | Type   | Required | Constraints and meaning               |
| --------- | ------ | -------- | ------------------------------------- |
| `id`      | string | yes      | 1 to 64 characters.                   |
| `api`     | string | yes      | At most 32 characters (may be empty). |
| `version` | string | yes      | At most 64 characters (may be empty). |

`id` and `api` mirror the fields of the same name of `ManifestProduct`
(`manifest.ts`), the description a host gives of itself when it checks a
manifest; `api` is "the connector API version of this host". `ManifestProduct`
has no counterpart for `version`.

> **Unspecified.** The format of `locale` (no BCP 47 check), of `product.api`
> and of `product.version` (no semver check here), and the content and purpose
> of `settings` are not defined. The manifest declares connection fields only,
> so no manifest field describes the keys of `settings`.

### Result

| Field                     | Type    | Required | Constraints and meaning                                                                                                                        |
| ------------------------- | ------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `families`                | array   | yes      | At most 16 items.                                                                                                                              |
| `families[].family`       | string  | yes      | At most 64 characters.                                                                                                                         |
| `families[].version`      | integer | yes      | Strictly positive.                                                                                                                             |
| `sdkVersion`              | string  | yes      | At most 64 characters.                                                                                                                         |
| `sandbox`                 | object  | yes      | What the process observes about its own sandbox, "checked on every launch".                                                                    |
| `sandbox.permission`      | boolean | yes      | Whether the Node.js permission model is active in the connector process.                                                                       |
| `extendedReasoningEffort` | boolean | no       | `true`: the connector implements [`ai.chatWithEffort`](ai-chat.md#aichatwitheffort). Absent or `false`: the host never sends it. Added in 1.2. |

> **Unspecified.** The format of `sdkVersion` is free, and what a host does
> when `sandbox.permission` is `false` is not defined.

> **Known limitation.** `sandbox.permission` describes a Node.js feature
> (the permission model). The manifest only allows `entry.runtime: "node"`, so
> the field has a meaning for every connector today, but it is not a generic
> description of a sandbox.

### Errors

The [common errors](#validation-and-errors-common-to-every-request). With the
reference peer, `protocol` other than `1`, a malformed `protocolVersion` or a
`locale` of one character is refused with `INVALID_PARAMS`.

### Example

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "initialize",
  "params": {
    "protocol": 1,
    "protocolVersion": "1.2.0",
    "product": { "id": "test-host", "api": "1.0.0", "version": "2.4.0" },
    "locale": "en-US",
    "families": ["ai.chat"],
    "settings": {},
    "connections": [
      {
        "id": "conn-1",
        "name": "Acme (work)",
        "settings": { "baseUrl": "https://api.example.org/v1", "timeoutSeconds": 60 },
        "secretsSet": ["apiKey"]
      }
    ]
  }
}
```

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "families": [{ "family": "ai.chat", "version": 1 }],
    "sdkVersion": "0.4.0",
    "sandbox": { "permission": true },
    "extendedReasoningEffort": true
  }
}
```

A host of another protocol major is refused by a 1.x connector:

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "error": { "code": -32602, "message": "invalid params for initialize" }
}
```

## Version negotiation

What the code allows, from launch to handshake:

1. **Before launch, from the manifest.** `judgeCompatibility` compares the
   manifest's `protocol` range with the protocol API version the host serves
   (`ManifestProduct.protocol`, `SYNAPLUG_PROTOCOL_API` = `1.2.0` when
   absent); a host listed in the manifest's `products` narrows the verdict
   with its `api`. A manifest with neither is refused (`product_not_listed`).
   See [Connector manifest](./manifest.md#compatibility-protocol-and-products) and
   [Versioning](./versioning.md).
2. **Protocol major.** `initialize.params.protocol` is the literal `1`: a
   connector built on this package refuses any other major with
   `INVALID_PARAMS`. The major of `SYNAPLUG_PROTOCOL_API` follows
   `SYNAPLUG_PROTOCOL`; what a breaking change bumps is described in two
   different ways by the source (see
   [Versioning](./versioning.md#protocol-number-and-protocol-api-version)).
3. **Protocol minor.** The host tells its version in `protocolVersion`;
   an absent field means `1.0.0`. The connector does not report its own
   protocol version in the result; the host's only information about it is
   the manifest's `protocol` range, which manifests written for 1.0 do not
   have.
4. **Compatible additions.** A minor version only adds optional fields and
   new requests (rule stated in `protocol.ts` and checked by
   `test/protocolCompat.test.ts` against the frozen copies of 1.0 and 1.1). An older
   peer drops the unknown fields and answers a new request with
   `METHOD_NOT_FOUND`.

The additions on this page are `protocolVersion` in the `initialize` params (1.1) and
`extendedReasoningEffort` in its result (1.2).

> **Unspecified.** No algorithm is written for the handshake: what a
> connector does when `protocolVersion` is absent or lower than the version it
> targets, whether a host may send 1.1 requests to a connector whose manifest
> has no `protocol` range (`ai.chatWithEffort` has its own rule: the connector
> must advertise it), and how either side reacts to a mismatch beyond the
> schema checks above.

### Families

This package defines two families: `ai.chat` version 1 and `design.mockup`
version 1. Image generation is a capability of an `ai.chat` model, not a
family.

- **Before launch.** `readManifest` keeps the manifest's `capabilities` whose
  `version` equals exactly the version the host lists for that family in
  `ManifestProduct.families`. Unknown families are ignored; a manifest with no
  known family is refused (`no_known_family`). See
  [Connector manifest](./manifest.md#families-and-capabilities).
- **In `initialize`.** The params carry family **names** only
  (`families: string[]`); the result carries **name and version** pairs.
  Neither list is checked against a list of known families: a family name in
  the manifest must match `^[a-z][a-z0-9]*(?:\.[a-z][a-zA-Z0-9]*)+$`, while
  `initialize` accepts any string of at most 64 characters.

> **Unspecified.** Which families the host lists in the params (all it knows,
> or those kept from the manifest), which ones the connector returns (those
> requested, those it serves, or their intersection), and what the host does
> when a family it expects is missing from the result or has another version
> are not defined.

## The connection view

A connection holds values for the fields the connector's manifest declares in
`connection.fields`. The connector sees it through `connectionViewSchema`
(type `ConnectionView`): "never its secrets".

| Field        | Type            | Required | Constraints and meaning                                                                                                                                                             |
| ------------ | --------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`         | string          | yes      | 1 to 256 characters (`PROTOCOL_LIMITS.idChars`). The `connectionId` of family requests and `host.secrets.*`.                                                                        |
| `name`       | string          | yes      | 1 to 200 characters.                                                                                                                                                                |
| `settings`   | object          | yes      | Keys at most 64 characters; values a string of at most 4,096 characters, a number or a boolean. The values of the non-secret fields declared in the manifest's `connection.fields`. |
| `secretsSet` | array of string | yes      | At most 32 items, each at most 64 characters. The names of the secret fields for which the host has a stored value.                                                                 |

The fields come from the manifest (`connectionFieldSchema`, see
[Connector manifest](./manifest.md#connection-settings-and-secrets)): each has an `id`
(`^[a-zA-Z][a-zA-Z0-9_]{0,63}$`), a `type` among `text`, `secret`, `url`,
`number` and `boolean`, a `required` flag, a localized `label` and an optional
`default`. Fields of type `secret` never appear in `settings`; their values
are read with [`host.secrets.get`](./host-services.md#hostsecretsget).

```json
{
  "multiple": true,
  "fields": [
    { "id": "baseUrl", "type": "url", "required": true, "label": { "en": "Base URL" } },
    {
      "id": "timeoutSeconds",
      "type": "number",
      "required": false,
      "label": { "en": "Timeout (s)" },
      "default": 60
    },
    { "id": "apiKey", "type": "secret", "required": true, "label": { "en": "API key" } }
  ]
}
```

With this `connection` block, the view in the `initialize` example above
carries `baseUrl` and `timeoutSeconds` in `settings`, and `apiKey` in
`secretsSet` only.

> **Unspecified.** The view's schema does not tie `settings` keys or
> `secretsSet` names to the declared fields (no pattern, no check of the
> field type), does not require `secretsSet` items to be unique, and does not
> say whether a field the user left empty is omitted or carries its
> `default`. The manifest's `connection.multiple` is a boolean the code does
> not describe further.

## `connections.changed`

| Direction         | Kind         | Params                           |
| ----------------- | ------------ | -------------------------------- |
| host to connector | notification | `connectionsChangedParamsSchema` |

| Field         | Type                                              | Required | Constraints        |
| ------------- | ------------------------------------------------- | -------- | ------------------ |
| `connections` | array of [connection views](#the-connection-view) | yes      | At most 256 items. |

Only a connector accepts it: a host peer that receives it reports a protocol
error (`notification not accepted: connections.changed`).

```json
{
  "jsonrpc": "2.0",
  "method": "connections.changed",
  "params": {
    "connections": [
      {
        "id": "conn-1",
        "name": "Acme (work)",
        "settings": { "baseUrl": "https://api.example.org/v2", "timeoutSeconds": 60 },
        "secretsSet": ["apiKey"]
      }
    ]
  }
}
```

Since 1.2, this notification makes every model list obtained before it stale for the
effort levels, whichever connections it carries: see
[`ai.chatWithEffort`](ai-chat.md#when-the-host-may-send-it).

> **Unspecified.** Whether `connections` is the complete current list (as in
> `initialize`) or only the changed connections, and which events trigger the
> notification (a new, edited or removed connection, a secret stored or
> erased), are not defined.

## `$/ping`

| Direction         | Kind    | Params  | Result             |
| ----------------- | ------- | ------- | ------------------ |
| host to connector | request | omitted | `pingResultSchema` |

The params schema is `z.undefined()`: `params` MUST be omitted. The result:

| Field | Type    | Required | Constraints      |
| ----- | ------- | -------- | ---------------- |
| `ok`  | boolean | yes      | Constant `true`. |

```json
{ "jsonrpc": "2.0", "id": 3, "method": "$/ping" }
```

```json
{ "jsonrpc": "2.0", "id": 3, "result": { "ok": true } }
```

Errors: the [common errors](#validation-and-errors-common-to-every-request).

> **Known limitation.** The generated JSON Schema of `$/ping.params` (and of
> `shutdown.params`) is `{}`, which accepts anything, because JSON Schema
> cannot express "omitted". The reference peer answers `"params": {}` or
> `"params": null` with `INVALID_PARAMS` when a handler is registered for the
> method (without one, `METHOD_NOT_FOUND` comes first).

> **Unspecified.** How often the host pings, the delay after which it
> considers the connector unresponsive, and what it then does are not
> defined.

## `shutdown`

| Direction         | Kind    | Params  | Result |
| ----------------- | ------- | ------- | ------ |
| host to connector | request | omitted | `null` |

`params` MUST be omitted, as for `$/ping`. The result MUST be `null`; a
reference handler that returns nothing (`undefined`) produces `null`.

```json
{ "jsonrpc": "2.0", "id": 4, "method": "shutdown" }
```

```json
{ "jsonrpc": "2.0", "id": 4, "result": null }
```

Errors: the [common errors](#validation-and-errors-common-to-every-request).

> **Unspecified.** What the connector does before answering (finish or
> abort requests in progress), whether it must exit afterwards, and what the
> host does if it does not answer or does not exit are not defined.

## `$/cancelRequest`

| Direction         | Kind         | Params                      |
| ----------------- | ------------ | --------------------------- |
| host to connector | notification | `cancelRequestParamsSchema` |

| Field | Type              | Required | Constraints                                                           |
| ----- | ----------------- | -------- | --------------------------------------------------------------------- |
| `id`  | integer or string | yes      | A string of at most 64 characters. The `id` of the request to cancel. |

```json
{ "jsonrpc": "2.0", "method": "$/cancelRequest", "params": { "id": 5 } }
```

```json
{ "jsonrpc": "2.0", "id": 5, "error": { "code": -32800, "message": "cancelled" } }
```

Behaviour of the reference peer:

- **Caller.** When the `AbortSignal` passed to `RpcPeer.request` fires, the
  peer forgets the call, sends `$/cancelRequest { id }` and rejects the call
  at once with `REQUEST_CANCELLED` (−32800). A signal already aborted before
  the call rejects it without sending anything. Any later response to that
  `id` is ignored.
- **Receiver.** The peer aborts the `AbortSignal` handed to the handler of the
  request with that `id`. An `id` that matches no request being served is
  ignored. If the handler then fails, the response is `REQUEST_CANCELLED`; if
  it ignores the signal and returns a value, that value is sent as a normal
  response once checked against the result schema (`INTERNAL_ERROR` if it does
  not match).
- `close(reason)` aborts every request being served and rejects every
  pending call.

> **Unspecified.** Whether the receiver must answer a cancelled request is not
> defined. The reference peer answers once the handler settles (with the
> result, `INTERNAL_ERROR` or `REQUEST_CANCELLED`), and sends nothing while the
> handler is still running or after `close`.

> **Known limitation.** `$/cancelRequest` is only in `CORE_NOTIFICATIONS`
> (host to connector), but the reference peer sends it in both directions:
> when a connector aborts one of its `host.*` calls, its peer sends
> `$/cancelRequest` to the host, and a host peer configured with
> `PLUGIN_NOTIFICATIONS` reports it as a protocol error
> (`notification not accepted: $/cancelRequest`).

> **Known limitation.** The `id` of `$/cancelRequest` (and of `$/progress`)
> accepts an empty string, while the envelope's `id` (`rpcIdSchema`) requires
> 1 to 64 characters.

## `$/progress`

| Direction         | Kind         | Params                 |
| ----------------- | ------------ | ---------------------- |
| connector to host | notification | `progressParamsSchema` |

| Field      | Type              | Required | Constraints and meaning                                                      |
| ---------- | ----------------- | -------- | ---------------------------------------------------------------------------- |
| `id`       | integer or string | yes      | A string of at most 64 characters. The `id` of the host request in progress. |
| `message`  | string            | no       | At most 512 characters.                                                      |
| `fraction` | number            | no       | From 0 to 1 inclusive.                                                       |

The reference peer hands the caller the `id` of each request before sending
it (the `onId` argument of `RpcPeer.request`), so that notifications citing
it (`ai.delta`, `$/progress`) can be tied to the call.

```json
{
  "jsonrpc": "2.0",
  "method": "$/progress",
  "params": { "id": 6, "message": "Rendering", "fraction": 0.4 }
}
```

> **Unspecified.** Which requests may report progress, whether `fraction`
> must grow, and what the host does with a `$/progress` whose `id` matches no
> pending request (the reference peer passes it to the handler without any
> check) are not defined.

## `host.log`

| Direction         | Kind         | Params                |
| ----------------- | ------------ | --------------------- |
| connector to host | notification | `hostLogParamsSchema` |

A structured log line from the connector. Type: `HostLogParams`.

| Field     | Type   | Required | Constraints and meaning                                                                                 |
| --------- | ------ | -------- | ------------------------------------------------------------------------------------------------------- |
| `level`   | string | yes      | One of `LOG_LEVELS`: `debug`, `info`, `warn`, `error`.                                                  |
| `code`    | string | yes      | At most 128 characters (may be empty).                                                                  |
| `message` | string | no       | At most 4,096 characters (`PROTOCOL_LIMITS.logMessageChars`).                                           |
| `fields`  | object | no       | Keys at most 64 characters; values a string of at most 1,024 characters, a number, a boolean or `null`. |

```json
{
  "jsonrpc": "2.0",
  "method": "host.log",
  "params": {
    "level": "warn",
    "code": "models.partial",
    "message": "The provider returned a partial model list.",
    "fields": { "connectionId": "conn-1", "received": 12, "retry": true, "region": null }
  }
}
```

A `host.log` that fails the schema (for example `"level": "trace"`) is a
protocol error on the host side.

> **Unspecified.** What the host does with a log line (store, display,
> forward, rate-limit), the meaning and format of `code`, and any rule on
> what a connector may put in `message` and `fields` are not defined.

## `host.netlog`

| Direction         | Kind         | Params                   |
| ----------------- | ------------ | ------------------------ |
| connector to host | notification | `hostNetlogParamsSchema` |

A network call made by the connector, reported by a connector runtime that
implements a network guard, when the host asks for it. Type: `HostNetlogParams`. According
to `protocol.ts`, the guard is for UI testing only (enabled with
`SYNAPLUG_NET_GUARD=loopback`): outside the loopback interface, the call is
refused. It is a testing aid, not a defence against a malicious connector.

| Field     | Type    | Required | Constraints and meaning                                    |
| --------- | ------- | -------- | ---------------------------------------------------------- |
| `api`     | string  | yes      | Constant `fetch`: the API through which the call was made. |
| `method`  | string  | yes      | At most 16 characters.                                     |
| `url`     | string  | yes      | At most 2,048 characters.                                  |
| `allowed` | boolean | yes      | Whether the guard let the call through.                    |

```json
{
  "jsonrpc": "2.0",
  "method": "host.netlog",
  "params": {
    "api": "fetch",
    "method": "POST",
    "url": "https://api.example.org/v1/chat",
    "allowed": false
  }
}
```

> **Known limitation.** The guard and its `SYNAPLUG_NET_GUARD` variable are
> not part of this package: they belong to the connector runtime (see
> [Transport](transport.md#environment-variables)). `api` is a
> constant: reporting another network API would change a closed value, which
> the compatibility rule forbids within a major version.

> **Unspecified.** How the host asks for the guard, and whether a connector
> that implements no guard must send `host.netlog`, are not defined.
