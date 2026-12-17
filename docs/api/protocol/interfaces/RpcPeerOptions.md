[@synaplug/protocol](../../README.md) / [@synaplug/protocol](../README.md) / RpcPeerOptions

# Interface: RpcPeerOptions

The options of an [RpcPeer](../classes/RpcPeer.md).

Each side configures `accepts` with the lists of the other side: a host
accepts [PLUGIN\_REQUESTS](../variables/PLUGIN_REQUESTS.md) and [PLUGIN\_NOTIFICATIONS](../variables/PLUGIN_NOTIFICATIONS.md), a
connector accepts [CORE\_REQUESTS](../variables/CORE_REQUESTS.md) and [CORE\_NOTIFICATIONS](../variables/CORE_NOTIFICATIONS.md).
Nothing else in the peer depends on the side.

## Properties

### accepts

> **accepts**: `object`

Methods this peer is allowed to RECEIVE (requests and notifications).
A request outside `requests` is answered with `METHOD_NOT_FOUND`; a
notification outside `notifications` is a protocol error.

#### notifications

> **notifications**: readonly (`"connections.changed"` \| `"$/cancelRequest"` \| `"ai.delta"` \| `"$/progress"` \| `"host.log"` \| `"host.netlog"`)[]

#### requests

> **requests**: readonly (`"mockup.generate"` \| `"mockup.edit"` \| `"mockup.applyDesignSystem"` \| `"mockup.newRemoteProject"` \| `"mockup.recover"` \| `"mockup.openTurn"` \| `"mockup.importImage"` \| `"mockup.testConnection"` \| `"mockup.extension"` \| `"initialize"` \| `"$/ping"` \| `"shutdown"` \| `"ai.listModels"` \| `"ai.testConnection"` \| `"ai.probeModel"` \| `"ai.chat"` \| `"ai.chatWithEffort"` \| `"ai.generateImage"` \| `"ai.editImage"` \| `"host.secrets.get"` \| `"host.secrets.set"` \| `"host.oauth.authorize"`)[]

## Methods

### newAbortController()

> **newAbortController**(): `object`

Creates an abort controller: supplied by the embedder, so this module stays pure.
The peer creates one for each request it serves.

#### Returns

`object`

A controller whose `signal` is handed to the request handler.

##### signal

> **signal**: `AbortSignal`

##### abort()

> **abort**(`reason?`): `void`

###### Parameters

###### reason?

`unknown`

###### Returns

`void`

***

### onProtocolError()?

> `optional` **onProtocolError**(`detail`): `void`

Called for every invalid message received. The peer only reports: it
keeps running and sends nothing back. What the embedder then does (stop
the other side, ignore the message) is not specified.

The `detail` texts are `invalid JSON-RPC message`, `error response without
an id`, `invalid result for <method>`, `invalid $/cancelRequest`,
`notification not accepted: <method>` and `invalid notification:
<method>`.

#### Parameters

##### detail

`string`

A short description of the fault.

#### Returns

`void`

***

### send()

> **send**(`message`): `void`

Hands one outgoing message to the channel. The message is a plain object;
encoding and framing it is the channel's job. If `send` throws, the peer
treats the message as not sent.

#### Parameters

##### message

`unknown`

The message to send.

#### Returns

`void`
