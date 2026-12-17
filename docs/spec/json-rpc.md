# JSON-RPC envelope

A host and a connector exchange JSON-RPC 2.0 messages: requests, responses
and notifications. This page defines the envelope of those messages, the
identifiers, the error object and the error codes. It also explains how a
received message is classified, and which side may send which method.

Source: [`jsonRpc.ts`](../../packages/protocol/src/jsonRpc.ts),
[`protocol.ts`](../../packages/protocol/src/protocol.ts),
[`imageGeneration.ts`](../../packages/protocol/src/imageGeneration.ts),
[`mockup.ts`](../../packages/protocol/src/mockup.ts)

Related pages: [Reference peer](reference-peer.md), [Transport](transport.md).

## Conventions

The key words MUST, MUST NOT, SHOULD and MAY are used as in RFC 2119. They
appear only where the schemas or the reference peer actually enforce a rule.

Identifiers in the code use **core** for the host and **plugin** for the
connector (`CORE_REQUESTS`, `PLUGIN_NOTIFICATIONS`, and so on). These names
are kept as they are. The prose on this page says "host" and "connector".

Field tables use the following notation:

- "string ≤ N" is a string of at most N characters (Unicode code points, as
  zod counts them; see [Units](limits.md#units)). "1–N" sets a minimum length
  too.
- "integer" is a JSON number with no fractional part, within the safe integer
  range of JavaScript: −(2^53 − 1) to 2^53 − 1.
- "any" means that the envelope schema accepts any value. The value is then
  checked against the schema of the method (see
  [Methods and directions](#methods-and-directions)).

The schemas are written with zod in the package. JSON Schema versions,
generated from them, are in
[`schemas/protocol-v1.2.schema.json`](../../packages/protocol/schemas/protocol-v1.2.schema.json),
under `jsonrpc.*` and `methods.*`. The zod schemas remain the reference.

## Messages

Every message is a JSON object with a `jsonrpc` member whose value is the
string `"2.0"` (`JSON_RPC_VERSION`). There are four shapes.

### Request

A call that expects a response. Schema: `rpcRequestSchema`, type
`RpcRequest`.

| Field     | Type              | Required | Constraints                     | Description                                     |
| --------- | ----------------- | -------- | ------------------------------- | ----------------------------------------------- |
| `jsonrpc` | string            | yes      | `"2.0"`                         | Protocol marker.                                |
| `id`      | integer or string | yes      | see [Identifiers](#identifiers) | Correlates the response with the request.       |
| `method`  | string            | yes      | 1–128                           | Method name.                                    |
| `params`  | any               | no       |                                 | Parameters. Omitted when the method takes none. |

```json
{
  "jsonrpc": "2.0",
  "id": 7,
  "method": "ai.listModels",
  "params": { "connectionId": "conn-1" }
}
```

A request for a method that takes no parameters omits `params`:

```json
{ "jsonrpc": "2.0", "id": 8, "method": "$/ping" }
```

### Notification

A message that expects no response. Schema: `rpcNotificationSchema`, type
`RpcNotification`. A notification has no `id` member.

| Field     | Type   | Required | Constraints | Description      |
| --------- | ------ | -------- | ----------- | ---------------- |
| `jsonrpc` | string | yes      | `"2.0"`     | Protocol marker. |
| `method`  | string | yes      | 1–128       | Method name.     |
| `params`  | any    | no       |             | Parameters.      |

```json
{
  "jsonrpc": "2.0",
  "method": "$/progress",
  "params": { "id": 12, "message": "Rendering", "fraction": 0.5 }
}
```

### Success response

The response to a request that succeeded. Schema: `rpcSuccessSchema`.

| Field     | Type              | Required | Constraints                     | Description                                                      |
| --------- | ----------------- | -------- | ------------------------------- | ---------------------------------------------------------------- |
| `jsonrpc` | string            | yes      | `"2.0"`                         | Protocol marker.                                                 |
| `id`      | integer or string | yes      | see [Identifiers](#identifiers) | The `id` of the request.                                         |
| `result`  | any               | yes      |                                 | The result. The member MUST be present; its value may be `null`. |

```json
{ "jsonrpc": "2.0", "id": 7, "result": { "models": [] } }
```

```json
{ "jsonrpc": "2.0", "id": 8, "result": { "ok": true } }
```

### Failure response

The response to a request that failed. Schema: `rpcFailureSchema`.

| Field     | Type                      | Required | Constraints                       | Description                         |
| --------- | ------------------------- | -------- | --------------------------------- | ----------------------------------- |
| `jsonrpc` | string                    | yes      | `"2.0"`                           | Protocol marker.                    |
| `id`      | integer, string or `null` | yes      | see [Identifiers](#identifiers)   | The `id` of the request, or `null`. |
| `error`   | object                    | yes      | see [Error object](#error-object) | What went wrong.                    |

```json
{
  "jsonrpc": "2.0",
  "id": 9,
  "error": {
    "code": -32001,
    "message": "rate limited",
    "data": { "kind": "RATE_LIMIT", "status": 429, "retryAfterMs": 2000 }
  }
}
```

### Extra members

The envelope schemas are not strict: a message with members other than those
listed above is not rejected. The parsed message keeps only the listed
members. The same holds for the object schemas of the methods: an unknown
member of `params` or `result` is dropped when the value is parsed. Two keyed
records are the exception: `sources` (`capabilitySourcesSchema`, in
`ai.listModels`, `ai.chat` and `ai.probeModel`) and `observed.durationsMs`
(`probeObservedSchema`) accept only a closed set of keys, and an unknown key
fails them. This is what lets an older peer accept an optional field added by
a later minor version (see [Compatibility](#compatibility)), but not a new key
in those two records.

## Identifiers

`rpcIdSchema` (type `RpcId`) defines the `id` of a request and of a
response:

| Form    | Constraints                                                       |
| ------- | ----------------------------------------------------------------- |
| integer | Any safe integer, negative and zero included. No fractional part. |
| string  | 1 to 64 characters.                                               |

`null` is not a valid request `id`. A failure response MAY carry `"id":
null`; a success response MUST NOT.

The two directions have separate identifier spaces. Each peer allocates the
ids of the requests it sends, and responses travel in the opposite direction.
A host request with id `1` and a connector request with id `1` are unrelated.

Ids are compared by type and value: the string `"1"` and the integer `1` are
different ids.

The notifications that refer to a request (`$/cancelRequest`, `$/progress`,
`ai.delta`) carry its id in `params.id`, with the schema
`integer or string ≤ 64`.

> **Known limitation.** The `params.id` schema of `$/cancelRequest`,
> `$/progress` and `ai.delta` accepts the empty string, which `rpcIdSchema`
> rejects. No request can have an empty-string id, so such a notification
> refers to no request.

> **Unspecified.** The protocol does not say whether an id may be reused, or
> whether ids must be unique among the requests in flight. The reference peer
> sends integers that start at 1 and grow by one, and never reuses one (see
> [Reference peer](reference-peer.md#outgoing-requests)).

## Error object

`rpcErrorSchema` (type `RpcError`) defines the `error` member of a failure
response.

| Field     | Type    | Required | Constraints | Description                                                                         |
| --------- | ------- | -------- | ----------- | ----------------------------------------------------------------------------------- |
| `code`    | integer | yes      |             | Error code. Any integer is valid on the wire; the protocol defines the codes below. |
| `message` | string  | yes      | ≤ 4,096     | A short description.                                                                |
| `data`    | any     | no       |             | Additional information. Defined only for `PROVIDER_ERROR`.                          |

> **Unspecified.** The protocol does not define the text of `message`. A
> receiver cannot rely on it: only `code` (and, for `PROVIDER_ERROR`,
> `data`) carries meaning. The texts sent by the reference peer are listed
> in [Reference peer](reference-peer.md#messages-sent-by-the-peer).

### Error codes

`RPC_ERRORS` lists the codes. The first five come from JSON-RPC 2.0; the
others belong to this protocol.

| Name                | Code   | Meaning                                                                                                          |
| ------------------- | ------ | ---------------------------------------------------------------------------------------------------------------- |
| `PARSE_ERROR`       | -32700 | JSON-RPC 2.0: the message could not be parsed.                                                                   |
| `INVALID_REQUEST`   | -32600 | JSON-RPC 2.0: the message is not a valid request.                                                                |
| `METHOD_NOT_FOUND`  | -32601 | The receiver does not serve this method: it is not one the receiver accepts, or no handler is registered for it. |
| `INVALID_PARAMS`    | -32602 | The `params` do not match the method's schema.                                                                   |
| `INTERNAL_ERROR`    | -32603 | The receiver failed while serving the request, or returned a result that does not match the method's schema.     |
| `REQUEST_CANCELLED` | -32800 | The call was cancelled by `$/cancelRequest`, as in the Language Server Protocol.                                 |
| `PROVIDER_ERROR`    | -32001 | The provider behind the connector refused the call or failed. `data` carries a `ProviderErrorData`.              |
| `HOST_REFUSED`      | -32002 | The host refused a `host.*` request, for example a secret of a connection that is not the connector's own.       |
| `NOT_IMPLEMENTED`   | -32003 | The method is reserved by the protocol but not served yet (for example `host.oauth.authorize`).                  |

The reference peer sends `METHOD_NOT_FOUND`, `INVALID_PARAMS`,
`INTERNAL_ERROR` and `REQUEST_CANCELLED` on its own. It sends
`PROVIDER_ERROR`, `HOST_REFUSED` and `NOT_IMPLEMENTED`, like any other code,
only when a handler throws an `RpcCallError` with that code, including one
received from a nested `request` call, which it relays unchanged (for example
the local `INVALID_REQUEST` rejection of an invalid result). It never sends
`PARSE_ERROR` or `INVALID_REQUEST` in answer to an invalid message; see
[Classification](#classification).

> **Unspecified.** The shape of `data` is defined only for `PROVIDER_ERROR`.
> For the other codes, `data` is free and carries no defined meaning.

### Provider error data

When `code` is `PROVIDER_ERROR`, `data` carries a `ProviderErrorData`
(schema `providerErrorDataSchema`). How the `ai.chat` family uses it is
described in [`ai.chat` family](ai-chat.md#provider_error).

| Field          | Type    | Required | Constraints                              | Description                                        |
| -------------- | ------- | -------- | ---------------------------------------- | -------------------------------------------------- |
| `kind`         | string  | yes      | one of `PROVIDER_ERROR_KINDS` (below)    | The class of the failure.                          |
| `status`       | integer | no       | 100–599                                  | The HTTP status returned by the provider.          |
| `headers`      | object  | no       | keys string ≤ 128, values string ≤ 1,024 | Response headers of the provider.                  |
| `body`         | string  | no       | ≤ 16,384                                 | Response body of the provider.                     |
| `retryAfterMs` | integer | no       | ≥ 0                                      | How long to wait before retrying, in milliseconds. |
| `providerCode` | string  | no       | ≤ 128                                    | The provider's own error code.                     |

`PROVIDER_ERROR_KINDS` (type `ProviderErrorKind`): `RATE_LIMIT`,
`QUOTA_EXHAUSTED`, `CREDIT_EXHAUSTED`, `SERVER_ERROR`, `CONTEXT_OVERFLOW`,
`STREAM_INTERRUPTED`, `AUTH_ERROR`, `INVALID_REQUEST`, `NETWORK_ERROR`,
`TIMEOUT`, `MODEL_NOT_FOUND`, `UNKNOWN`.

> **Unspecified.** The protocol does not say whether a receiver must validate
> `data` against `providerErrorDataSchema`, nor what it does when `data` is
> absent or invalid. The reference peer passes `data` through without
> checking it.

## Classification

`classifyRpcMessage(raw)` sorts a received value into one of four kinds
(type `RpcMessage`): `request`, `notification`, `success` or `failure`. It
returns `null` when the value is not a valid message. The steps are:

1. A value that is not an object, is `null`, or is an array is invalid.
2. If the object has a `method` member:
   - with an `id` member, it is a request, checked against `rpcRequestSchema`;
   - without one, it is a notification, checked against
     `rpcNotificationSchema`.
3. Otherwise, if it has an `error` member, it is a failure response, checked
   against `rpcFailureSchema`.
4. Otherwise, if it has a `result` member, it is a success response, checked
   against `rpcSuccessSchema`.
5. Otherwise, the value is invalid.

If the check of step 2, 3 or 4 fails, the result is `null`: the classifier
never tries another kind. For example, a message with both `method` and
`result` is classified as a request, and a message with both `error` and
`result` as a failure. A request whose `id` is `null` is invalid.

The classifier checks the envelope only. The `params` and `result` are
checked later, against the schema of the method.

A value that classifies as `null` is an invalid message. Every message is
validated on both sides, and an invalid message is a fault of the peer that
sent it (`protocol.ts`).

### Batches

JSON-RPC batches are not supported. An array is invalid (step 1). A peer
MUST NOT send a batch: each message travels on its own.

> **Unspecified.** JSON-RPC 2.0 asks a server to answer an invalid request
> with `INVALID_REQUEST` (or `PARSE_ERROR`) and `"id": null`. The protocol
> does not say whether a peer must do so. The reference peer sends no
> response to an invalid message; it reports a protocol error to its
> embedder instead (see
> [Reference peer](reference-peer.md#protocol-errors)).

## Building messages

The package exports four builders. They do not validate their arguments.

| Function                           | Returns                                                                       |
| ---------------------------------- | ----------------------------------------------------------------------------- |
| `rpcRequest(id, method, params?)`  | A request. When `params` is `undefined`, the `params` member is omitted.      |
| `rpcNotification(method, params?)` | A notification. When `params` is `undefined`, the `params` member is omitted. |
| `rpcSuccess(id, result)`           | A success response. A `result` of `undefined` becomes `null`.                 |
| `rpcFailure(id, error)`            | A failure response. `id` may be `null`.                                       |

## Methods and directions

Each method has a fixed direction. Four lists in `protocol.ts` say which side
sends what:

| Constant               | Sender    | Receiver  | Kind          | Methods                                                                                                                                                                                                                                                                                                                                                        |
| ---------------------- | --------- | --------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CORE_REQUESTS`        | host      | connector | requests      | `initialize`, `$/ping`, `shutdown`, `ai.listModels`, `ai.testConnection`, `ai.probeModel`, `ai.chat`, `ai.chatWithEffort`, `ai.generateImage`, `ai.editImage`, `mockup.generate`, `mockup.edit`, `mockup.applyDesignSystem`, `mockup.newRemoteProject`, `mockup.recover`, `mockup.openTurn`, `mockup.importImage`, `mockup.testConnection`, `mockup.extension` |
| `CORE_NOTIFICATIONS`   | host      | connector | notifications | `connections.changed`, `$/cancelRequest`                                                                                                                                                                                                                                                                                                                       |
| `PLUGIN_REQUESTS`      | connector | host      | requests      | `host.secrets.get`, `host.secrets.set`, `host.oauth.authorize`                                                                                                                                                                                                                                                                                                 |
| `PLUGIN_NOTIFICATIONS` | connector | host      | notifications | `ai.delta`, `$/progress`, `host.log`, `host.netlog`                                                                                                                                                                                                                                                                                                            |

The types `CoreRequestMethod` and `PluginRequestMethod` are the members of
`CORE_REQUESTS` and `PLUGIN_REQUESTS`. `MOCKUP_CORE_REQUESTS` lists the
`mockup.*` methods.

A peer MUST NOT send a method outside its own lists. The receiver refuses it:
the reference peer answers a request it does not accept with
`METHOD_NOT_FOUND`, and reports a notification it does not accept as a
protocol error.

> **Known limitation.** `$/cancelRequest` is listed only from the host to the
> connector. The reference peer still sends it when a connector cancels one
> of its own `host.*` requests, and a host that accepts only
> `PLUGIN_NOTIFICATIONS` reports it as a protocol error. See
> [Reference peer](reference-peer.md#known-limitations).

### Request schemas

`REQUEST_SCHEMAS` maps every request to the schema of its `params` and of its
`result`. The types `RequestMethod`, `ParamsOf<M>` and `ResultOf<M>` are
derived from it. `IMAGE_REQUEST_SCHEMAS` and `MOCKUP_REQUEST_SCHEMAS` are
merged into it.

| Method                     | Direction        | Since | `params` schema                       | `result` schema                    | Defined in                                                         |
| -------------------------- | ---------------- | ----- | ------------------------------------- | ---------------------------------- | ------------------------------------------------------------------ |
| `initialize`               | host → connector | 1.0   | `initializeParamsSchema`              | `initializeResultSchema`           | [Lifecycle](lifecycle.md#initialize)                               |
| `$/ping`                   | host → connector | 1.0   | none: omitted                         | `pingResultSchema`                 | [Lifecycle](lifecycle.md#ping)                                     |
| `shutdown`                 | host → connector | 1.0   | none: omitted                         | `null`                             | [Lifecycle](lifecycle.md#shutdown)                                 |
| `ai.listModels`            | host → connector | 1.0   | `listModelsParamsSchema`              | `listModelsResultSchema`           | [Models](models.md#ailistmodels)                                   |
| `ai.testConnection`        | host → connector | 1.0   | `testConnectionParamsSchema`          | `testConnectionResultSchema`       | [Models](models.md#aitestconnection)                               |
| `ai.probeModel`            | host → connector | 1.0   | `probeModelParamsSchema`              | `probeModelResultSchema`           | [Models](models.md#aiprobemodel)                                   |
| `ai.chat`                  | host → connector | 1.0   | `chatParamsSchema`                    | `chatResultSchema`                 | [`ai.chat` family](ai-chat.md#aichat)                              |
| `ai.chatWithEffort`        | host → connector | 1.2   | `chatWithEffortParamsSchema`          | `chatResultSchema`                 | [`ai.chat` family](ai-chat.md#aichatwitheffort)                    |
| `ai.generateImage`         | host → connector | 1.1   | `generateImageParamsSchema`           | `generateImageResultSchema`        | [Images](images.md#aigenerateimage)                                |
| `ai.editImage`             | host → connector | 1.1   | `editImageParamsSchema`               | `generateImageResultSchema`        | [Images](images.md#aieditimage)                                    |
| `mockup.generate`          | host → connector | 1.0   | `mockupGenerateParamsSchema`          | `mockupOutcomeSchema`              | [`design.mockup` family](design-mockup.md#mockupgenerate)          |
| `mockup.edit`              | host → connector | 1.0   | `mockupEditParamsSchema`              | `mockupOutcomeSchema`              | [`design.mockup` family](design-mockup.md#mockupedit)              |
| `mockup.applyDesignSystem` | host → connector | 1.0   | `mockupApplyDesignSystemParamsSchema` | `mockupRefResultSchema`            | [`design.mockup` family](design-mockup.md#mockupapplydesignsystem) |
| `mockup.newRemoteProject`  | host → connector | 1.0   | `mockupNewRemoteProjectParamsSchema`  | `mockupRefResultSchema`            | [`design.mockup` family](design-mockup.md#mockupnewremoteproject)  |
| `mockup.recover`           | host → connector | 1.0   | `mockupRecoverParamsSchema`           | `mockupRecoverResultSchema`        | [`design.mockup` family](design-mockup.md#mockuprecover)           |
| `mockup.openTurn`          | host → connector | 1.1   | `mockupOpenTurnParamsSchema`          | `mockupOpenTurnResultSchema`       | [`design.mockup` family](design-mockup.md#mockupopenturn)          |
| `mockup.importImage`       | host → connector | 1.1   | `mockupImportImageParamsSchema`       | `mockupImportImageResultSchema`    | [`design.mockup` family](design-mockup.md#mockupimportimage)       |
| `mockup.testConnection`    | host → connector | 1.1   | `mockupTestConnectionParamsSchema`    | `mockupTestConnectionResultSchema` | [`design.mockup` family](design-mockup.md#mockuptestconnection)    |
| `mockup.extension`         | host → connector | 1.1   | `mockupExtensionParamsSchema`         | `mockupExtensionResultSchema`      | [`design.mockup` family](design-mockup.md#mockupextension)         |
| `host.secrets.get`         | connector → host | 1.0   | `secretsGetParamsSchema`              | `secretsGetResultSchema`           | [Host services](host-services.md#hostsecretsget)                   |
| `host.secrets.set`         | connector → host | 1.0   | `secretsSetParamsSchema`              | `null`                             | [Host services](host-services.md#hostsecretsset)                   |
| `host.oauth.authorize`     | connector → host | 1.0   | `oauthAuthorizeParamsSchema`          | `null`                             | [Host services](host-services.md#hostoauthauthorize)               |

"Since" is the protocol API version that added the method: 1.0 methods are in
the frozen 1.0 copy of the protocol (`test/frozen/protocol-v1.0.frozen.json`),
1.1 methods also in the frozen 1.1 copy
(`test/frozen/protocol-v1.1.frozen.json`), and the 1.2 method only in the
current one.

"none: omitted" means that the `params` schema accepts only `undefined`: the
request MUST NOT have a `params` member. A `$/ping` or `shutdown` request
with `"params": null` or `"params": {}` fails with `INVALID_PARAMS` (with the
reference peer, once a handler is registered for the method; without one,
`METHOD_NOT_FOUND` comes first). The JSON
Schema version shows this schema as `{}`, because JSON Schema cannot express
an absent value.

A result schema of `null` means that the result MUST be `null`.

### Notification schemas

`NOTIFICATION_SCHEMAS` maps every notification to the schema of its
`params`. The types `NotificationMethod` and `NotificationParamsOf<M>` are
derived from it. All six notifications exist since 1.0.

| Method                | Direction        | `params` schema                  | Defined in                                       |
| --------------------- | ---------------- | -------------------------------- | ------------------------------------------------ |
| `connections.changed` | host → connector | `connectionsChangedParamsSchema` | [Lifecycle](lifecycle.md#connectionschanged)     |
| `$/cancelRequest`     | host → connector | `cancelRequestParamsSchema`      | [Lifecycle](lifecycle.md#cancelrequest)          |
| `ai.delta`            | connector → host | `deltaParamsSchema`              | [`ai.chat` family](ai-chat.md#streaming-aidelta) |
| `$/progress`          | connector → host | `progressParamsSchema`           | [Lifecycle](lifecycle.md#progress)               |
| `host.log`            | connector → host | `hostLogParamsSchema`            | [Lifecycle](lifecycle.md#hostlog)                |
| `host.netlog`         | connector → host | `hostNetlogParamsSchema`         | [Lifecycle](lifecycle.md#hostnetlog)             |

### The `$/` methods

Three methods start with `$/` and serve the channel itself rather than a
family: [`$/ping`](lifecycle.md#ping) (request, host → connector, no
`params`, result `{ "ok": true }`),
[`$/cancelRequest`](lifecycle.md#cancelrequest) (notification, host →
connector) and [`$/progress`](lifecycle.md#progress) (notification,
connector → host). Their fields are defined on
[Lifecycle and base messages](lifecycle.md). What the reference peer does
with `$/cancelRequest` is described in
[Reference peer](reference-peer.md#cancellation).

```json
{ "jsonrpc": "2.0", "method": "$/cancelRequest", "params": { "id": 9 } }
```

> **Unspecified.** The protocol does not say in which order a notification
> that refers to a request (`$/progress`, `ai.delta`) and the response to
> that request must arrive, nor what a receiver does with such a
> notification once the response has arrived.

## Compatibility

`SYNAPLUG_PROTOCOL` is `1`, and `SYNAPLUG_PROTOCOL_API` is `"1.2.0"`. A peer
validates every message against its own schemas, and a message that fails
them is a fault. A compatible addition can therefore only be:

- an optional field: an older peer drops it when it parses the value (see
  [Extra members](#extra-members));
- a new request: an older peer answers `METHOD_NOT_FOUND`.

A compatible addition can never be a new value in a closed list (an enum), a
new required field, or a new key in a record with closed keys (`sources`,
`durationsMs`); capabilities tracked after 1.0 go through `extraSources`.

> **Known limitation.** A new notification is not a compatible addition in
> practice: the reference peer reports a notification it does not accept as a
> protocol error, and does not ignore it. See
> [Reference peer](reference-peer.md#known-limitations).
