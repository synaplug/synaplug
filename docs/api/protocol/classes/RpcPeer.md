[@synaplug/protocol](../../README.md) / [@synaplug/protocol](../README.md) / RpcPeer

# Class: RpcPeer

The reference implementation of one end of the JSON-RPC channel, the same
class on both sides: the host and the connector.

It correlates requests and responses, validates every message it receives
against the protocol schemas ([REQUEST\_SCHEMAS](../variables/REQUEST_SCHEMAS.md),
[NOTIFICATION\_SCHEMAS](../variables/NOTIFICATION_SCHEMAS.md)), validates the params of the requests it sends
and the results of its handlers, handles cancellation and closes cleanly.
It does not validate the notifications it sends.

It has no transport, no framing and no timer: a call can stay pending for
ever, until the caller aborts its `signal` or the embedder calls
[RpcPeer.close](#close). It knows no session state (it does not require
`initialize` first, nor refuse messages after `shutdown`), does not
negotiate versions, and sets no limit on the requests in flight.

## Constructors

### Constructor

> **new RpcPeer**(`options`): `RpcPeer`

#### Parameters

##### options

[`RpcPeerOptions`](../interfaces/RpcPeerOptions.md)

The channel, the methods this peer accepts, the abort
  controller factory and the protocol error callback.

#### Returns

`RpcPeer`

## Accessors

### isClosed

#### Get Signature

> **get** **isClosed**(): `boolean`

`true` once [RpcPeer.close](#close) has been called.

##### Returns

`boolean`

## Methods

### close()

> **close**(`reason`): `void`

Closes the peer: pending calls are rejected, requests being served are aborted.

A second call does nothing. Every pending call is rejected with
`INTERNAL_ERROR`, whose message is `reason`, and the signal of every
request being served is aborted with `reason`. It sends nothing and does
not close the channel. Afterwards, [RpcPeer.request](#request) rejects at once,
[RpcPeer.notify](#notify) and [RpcPeer.receive](#receive) do nothing, and a
handler that completes later sends no response.

#### Parameters

##### reason

`string`

The close reason, used as the message of the rejections.

#### Returns

`void`

***

### handle()

> **handle**\<`M`\>(`method`, `handler`): `void`

Registers the handler of a request method. A second call for the same
method replaces the first. A handler for a method that is not in
`accepts.requests` is never called. Until a handler is registered, a
request for an accepted method is answered with `METHOD_NOT_FOUND`.

#### Type Parameters

##### M

`M` *extends* `"mockup.generate"` \| `"mockup.edit"` \| `"mockup.applyDesignSystem"` \| `"mockup.newRemoteProject"` \| `"mockup.recover"` \| `"mockup.openTurn"` \| `"mockup.importImage"` \| `"mockup.testConnection"` \| `"mockup.extension"` \| `"initialize"` \| `"$/ping"` \| `"shutdown"` \| `"ai.listModels"` \| `"ai.testConnection"` \| `"ai.probeModel"` \| `"ai.chat"` \| `"ai.chatWithEffort"` \| `"ai.generateImage"` \| `"ai.editImage"` \| `"host.secrets.get"` \| `"host.secrets.set"` \| `"host.oauth.authorize"`

#### Parameters

##### method

`M`

The request method.

##### handler

[`RequestHandler`](../type-aliases/RequestHandler.md)\<`M`\>

Its handler.

#### Returns

`void`

***

### notify()

> **notify**\<`M`\>(`method`, `params`): `void`

Sends a notification at once. It does NOT validate `params` and does not
check the direction: the receiver validates them. After
[RpcPeer.close](#close), it does nothing. An error thrown by `send` is
ignored.

#### Type Parameters

##### M

`M` *extends* `"connections.changed"` \| `"$/cancelRequest"` \| `"ai.delta"` \| `"$/progress"` \| `"host.log"` \| `"host.netlog"`

#### Parameters

##### method

`M`

The notification method.

##### params

[`NotificationParamsOf`](../type-aliases/NotificationParamsOf.md)\<`M`\>

Its params, sent as given.

#### Returns

`void`

***

### on()

> **on**\<`M`\>(`method`, `handler`): `void`

Registers the handler of a notification method. A second call for the
same method replaces the first. A handler registered for
`$/cancelRequest` is never called: the peer handles it itself. An
accepted notification with no handler is dropped.

#### Type Parameters

##### M

`M` *extends* `"connections.changed"` \| `"$/cancelRequest"` \| `"ai.delta"` \| `"$/progress"` \| `"host.log"` \| `"host.netlog"`

#### Parameters

##### method

`M`

The notification method.

##### handler

[`NotificationHandler`](../type-aliases/NotificationHandler.md)\<`M`\>

Its handler.

#### Returns

`void`

***

### receive()

> **receive**(`raw`): `void`

Hands over a message received from the channel.

After [RpcPeer.close](#close), every message is ignored. Otherwise the
envelope is classified ([classifyRpcMessage](../functions/classifyRpcMessage.md)); an invalid one is a
protocol error, with no response. Then:

- a response settles the pending call with the same id (compared by type
  and value). A response whose id matches no pending call, such as a late
  response to a cancelled call, is ignored; a failure with a `null` id is
  a protocol error. A success has its result checked against the result
  schema of the pending call's method.
- a notification: `$/cancelRequest`, if accepted, is handled by the peer
  itself and aborts the request being served under that id (an unknown id
  is ignored); a notification outside `accepts.notifications`, or whose
  params do not match its schema, is a protocol error; otherwise the
  registered handler, if any, is called with the parsed params.
- a request is served: `METHOD_NOT_FOUND` if the method is not in
  `accepts.requests` or has no handler, `INVALID_PARAMS` if the params do
  not match; otherwise the handler is called with the parsed params, its
  signal and the id. Its result (`undefined` becomes `null`) is sent if it
  matches the result schema, `INTERNAL_ERROR` otherwise. If it throws:
  `REQUEST_CANCELLED` when its signal is aborted, whatever the error; the
  `code`, `message` and `data` of an [RpcCallError](RpcCallError.md), unchanged; or
  `INTERNAL_ERROR` with the error's message (or the thrown value turned
  into a string) cut to its first 4,096 UTF-16 code units, hence at most
  4,096 characters. Nothing is sent if the peer was
  closed in the meantime. A handler that returns a value after its signal
  was aborted still has that value sent as a normal response.

Requests being served are kept by id: a request that reuses the id of one
still being served replaces it in that table, so `$/cancelRequest` then
reaches only the latest one, and the first one to complete removes the
entry.

#### Parameters

##### raw

`unknown`

A decoded value, not text.

#### Returns

`void`

***

### request()

> **request**\<`M`\>(`method`, `params`, `signal?`, `onId?`): `Promise`\<[`ResultOf`](../type-aliases/ResultOf.md)\<`M`\>\>

Calls `method`. `onId` receives the call's identifier before sending: the
notifications that cite it (`ai.delta`, `$/progress`) are tied to it.

The steps, in order:

1. if the peer is closed, the call is rejected; nothing is sent;
2. `params` is checked against the method's params schema; if it does not
   match, the call is rejected; nothing is sent;
3. if `signal` is already aborted, the call is rejected; nothing is sent;
4. the peer takes the next id: integers that start at 1 and grow by one,
   never reused; steps 1 to 3 do not use one;
5. `onId(id)` is called;
6. the request is sent with the parsed params (unknown members removed;
   `undefined` params leave out the `params` member).

Aborting `signal` after sending removes the pending call, sends
`$/cancelRequest { id }` and rejects the call at once; a later response to
that id is ignored. `$/cancelRequest` is sent whatever the side, although
[CORE\_NOTIFICATIONS](../variables/CORE_NOTIFICATIONS.md) lists it from the host to the connector only: a
host that accepts only [PLUGIN\_NOTIFICATIONS](../variables/PLUGIN_NOTIFICATIONS.md) reports it as a
protocol error. The peer does not check that the other side accepts
`method`, and sets no deadline.

#### Type Parameters

##### M

`M` *extends* `"mockup.generate"` \| `"mockup.edit"` \| `"mockup.applyDesignSystem"` \| `"mockup.newRemoteProject"` \| `"mockup.recover"` \| `"mockup.openTurn"` \| `"mockup.importImage"` \| `"mockup.testConnection"` \| `"mockup.extension"` \| `"initialize"` \| `"$/ping"` \| `"shutdown"` \| `"ai.listModels"` \| `"ai.testConnection"` \| `"ai.probeModel"` \| `"ai.chat"` \| `"ai.chatWithEffort"` \| `"ai.generateImage"` \| `"ai.editImage"` \| `"host.secrets.get"` \| `"host.secrets.set"` \| `"host.oauth.authorize"`

#### Parameters

##### method

`M`

The request method.

##### params

[`ParamsOf`](../type-aliases/ParamsOf.md)\<`M`\>

Its params, checked against the method's params schema.

##### signal?

`AbortSignal`

Aborts the call.

##### onId?

(`id`) => `void`

Receives the request id before the request is sent.

#### Returns

`Promise`\<[`ResultOf`](../type-aliases/ResultOf.md)\<`M`\>\>

The result, validated against the method's result schema (unknown
  members removed).

#### Throws

[RpcCallError](RpcCallError.md) The promise rejects with:
  - `INTERNAL_ERROR`, message the close reason, when the peer is closed
    before or during the call;
  - `INVALID_PARAMS` (`invalid params for <method>`) when `params` does not
    match;
  - `REQUEST_CANCELLED` (`cancelled`) when `signal` is aborted, before or
    after sending;
  - `INTERNAL_ERROR` (`channel closed`) when `send` throws;
  - `INVALID_REQUEST` (`invalid result for <method>`) when the received
    result does not match its schema, which is also reported as a
    protocol error;
  - the `code`, `message` and `data` of a failure response from the other
    side, `data` not validated.
