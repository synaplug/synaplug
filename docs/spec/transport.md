# Transport

The protocol package defines **no transport and no framing**. It defines
messages as values, and the [reference peer](reference-peer.md) exchanges
them through two functions supplied by its embedder. How those values cross
a process boundary is outside the package. This page states what the
package leaves open, then describes, for information, the Node.js binding
that existing implementations use.

Source: [`rpcPeer.ts`](../../packages/protocol/src/rpcPeer.ts),
[`jsonRpc.ts`](../../packages/protocol/src/jsonRpc.ts),
[`protocol.ts`](../../packages/protocol/src/protocol.ts),
[`mockup.ts`](../../packages/protocol/src/mockup.ts),
[`imageGeneration.ts`](../../packages/protocol/src/imageGeneration.ts)

Related pages: [JSON-RPC envelope](json-rpc.md), [Reference peer](reference-peer.md).

The code names the host **core** and the connector **plugin**. The prose
says "host" and "connector".

## What the package defines

The package works on **decoded values**, never on bytes or text:

- `RpcPeer` hands each outgoing message, a plain object, to
  `RpcPeerOptions.send(message)`.
- The embedder hands each received message to `RpcPeer.receive(raw)` as a
  value. `classifyRpcMessage` accepts only objects: a string, such as an
  undecoded JSON text, is an invalid message.
- One call to `send` carries one message, and one call to `receive` takes
  one message. There are no batches (see
  [Batches](json-rpc.md#batches)).

The package defines nothing else about the channel. In particular:

> **Unspecified.** The channel: a pipe, a socket, an IPC channel or a
> message port. The process model: which side starts the other, and how.

> **Unspecified.** The encoding and the framing: JSON text, newline-delimited
> JSON, `Content-Length` headers, or a structured-clone serializer. The
> character encoding of a text form.

> **Unspecified.** Message size: no limit applies to a whole message beyond
> the bounds of the schemas.

> **Unspecified.** Ordering: whether messages arrive in the order they were
> sent, in particular a notification that cites a request (`ai.delta`,
> `$/progress`) and the response to that request.

> **Unspecified.** Timeouts and liveness: the deadlines of `initialize`,
> `$/ping`, `shutdown` or any other call, and when a silent peer counts as
> gone.

### Binary values

Some fields hold bytes, not text: the images of `ai.generateImage` and
`ai.editImage`, and those of the `design.mockup` family. Their schema,
`imageBytesSchema`, accepts only a `Uint8Array` instance (a Node.js `Buffer`
is one) of at most 25 MiB. A base64 string fails it.

A transport that carries these methods must therefore deliver a
`Uint8Array` as a `Uint8Array`. Plain JSON text cannot do that: it turns a
`Uint8Array` into an object with numeric keys, which fails the schema. The
JSON Schema version of the protocol shows these fields as `{}`, because
JSON Schema cannot describe them.

Messages without bytes go through JSON text unchanged: the reference tests
pass every message through `JSON.parse(JSON.stringify(message))`.

> **Unspecified.** An encoding of bytes for a text transport (for example
> base64) is not defined. A transport that only carries JSON text cannot
> carry `ai.generateImage`, `ai.editImage` or the `mockup.*` methods that
> hold images.

## Node.js binding (informative)

This section describes the binding that existing hosts and connectors use.
It is **informative**: it is not part of the protocol package and binds no
implementation. Making it normative would go through the
[proposal process](../proposals/README.md). Values below are
those of the existing implementations; marked points are not established.

### One process per connector

The host runs each connector in its own Node.js process:

- The host starts the process with Node.js `child_process.fork`, on the
  connector's entry file (a single JavaScript file, already bundled).
- The working directory is the connector's **data directory**.
- Standard input, output and error are ignored. Anything the connector
  writes to its console is lost: it logs through the `host.log`
  notification.
- The only channel is the Node.js IPC channel of `fork`, with
  `serialization: 'advanced'` (see
  [Structured clone](#structured-clone)).
- The environment is built from scratch: the process inherits nothing from
  the host's environment except the variables listed in
  [Environment variables](#environment-variables).
- When the host enables the Node.js permission model, it passes these flags
  on the command line (`execArgv`):
  `--permission`, `--allow-fs-read=<connector directory>`,
  `--allow-fs-read=<data directory>`, `--allow-fs-write=<data directory>`,
  plus `--allow-fs-read` for each read path the user granted,
  `--allow-fs-read` and `--allow-fs-write` for each read-write path, and
  `--allow-child-process` when the process permission is granted (see
  [Permissions](permissions.md)). Paths are real paths, with symbolic links resolved, because the
  permission model compares real paths.

The host starts a connector on the first call that needs it, not at
install time.

> **Unspecified.** The Node.js versions a connector can rely on. The
> protocol package itself declares `node >= 22`.

### Channel on the connector side

The connector finds its channel in one of two ways:

1. **IPC channel.** If `process.send` is a function, the connector sends
   with `process.send(message)` and receives with
   `process.on('message', …)`. This is the channel of `fork`.
2. **Message port.** If the runtime exposes `process.parentPort` (a runtime
   that transfers message ports to its child processes), the connector waits
   for a first message on the parent port whose `data` is:

   ```json
   { "type": "synaplug:port" }
   ```

   and whose `ports[0]` is a message port. That port then carries every
   protocol message, in both directions. Nothing is ever written on the
   parent port itself, and other messages on it are ignored. In this
   variant the host passes the permission flags through `NODE_OPTIONS`,
   each path in double quotes, because such runtimes ignore `execArgv`.

The message-port check comes first. The string `synaplug:port` is not a
protocol message: it is the handshake of the binding, and it is defined
outside the protocol package. Existing hosts launch connectors through the
IPC channel; existing connectors accept both.

A connector that finds neither channel exits with code 70.

> **Unspecified.** A binding for other runtimes or other channels (standard
> input and output, sockets).

### Handshake

Once the process has started, the host:

1. creates its `RpcPeer`, accepting `PLUGIN_REQUESTS` and
   `PLUGIN_NOTIFICATIONS`, and starts reading the channel;
2. sends `initialize` as its first request, with a deadline of 15 seconds;
3. if it expects the permission model, checks `sandbox.permission` in the
   result, and stops the connector if it is `false`;
4. sends `connections.changed` if the connections changed while the
   connector was starting.

A connector reports `sandbox.permission: true` when `process.permission`
exists and refuses writing to the root directory
(`process.permission.has('fs.write', '/')` is `false`).

Example: the host's `initialize` request.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "initialize",
  "params": {
    "protocol": 1,
    "protocolVersion": "1.2.0",
    "product": { "id": "test-host", "api": "1.0.0", "version": "0.1.0" },
    "locale": "en",
    "families": ["ai.chat"],
    "settings": {},
    "connections": [
      {
        "id": "conn-1",
        "name": "Default",
        "settings": { "baseUrl": "https://api.example.org" },
        "secretsSet": ["apiKey"]
      }
    ]
  }
}
```

The connector's response:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "families": [{ "family": "ai.chat", "version": 1 }],
    "sdkVersion": "0.1.0",
    "sandbox": { "permission": true }
  }
}
```

The `initialize` fields themselves are defined by `initializeParamsSchema`
and `initializeResultSchema`, on
[Lifecycle and base messages](lifecycle.md#initialize).

> **Unspecified.** Whether a host may send another request before the
> response to `initialize`, and what a connector does with one.

### Environment variables

The host sets these variables in the connector's environment:

| Variable             | Value                                               | Notes                                                                                                                                                                                                                                                 |
| -------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SYNAPLUG_DIR`       | Absolute path of the installed connector directory. | Under the permission model: readable, not writable.                                                                                                                                                                                                   |
| `SYNAPLUG_DATA_DIR`  | Absolute path of the connector's data directory.    | Under the permission model: readable and writable. Also the working directory.                                                                                                                                                                        |
| `SYNAPLUG_LOCALE`    | The host's locale.                                  |                                                                                                                                                                                                                                                       |
| `SYNAPLUG_NET_GUARD` | `loopback`                                          | Set only for user-interface tests. The connector runtime then refuses every `fetch` call outside the loopback interface, and reports each call with a `host.netlog` notification. This is a testing aid, not a defence against a malicious connector. |

The host also copies, when they are set in its own environment, the proxy
and certificate variables `HTTPS_PROXY`, `https_proxy`, `HTTP_PROXY`,
`http_proxy`, `NO_PROXY`, `no_proxy` and `NODE_EXTRA_CA_CERTS`. When a proxy
variable is set, it also sets `NODE_USE_ENV_PROXY=1`, and adds `localhost`,
`127.0.0.1` and `::1` to `NO_PROXY`, so that local services stay direct.

When the user grants the connector's environment permission, the host
copies the granted variables from its own environment. They never replace a
`SYNAPLUG_*` variable, and the variables the host sets after them (the
proxy variables above, `NODE_USE_ENV_PROXY`, and `NODE_OPTIONS` in the
message-port variant) replace them.

> **Unspecified.** Whether other `SYNAPLUG_*` names are reserved, whether a
> host may add variables that its own launcher needs, and what a connector
> does when a variable is missing.

### Structured clone

Messages cross the IPC channel as JavaScript values serialized by the V8
structured-clone serializer (`serialization: 'advanced'`), not as JSON text.
For an implementer, this means:

- A `Uint8Array` arrives as bytes, with no base64 step. This is what makes
  the binary fields of `ai.generateImage`, `ai.editImage` and the
  `design.mockup` family work (see [Binary values](#binary-values)).
- A member whose value is `undefined` survives the trip, where JSON would
  drop it. The schemas accept `undefined` wherever a member is optional.
- A value that the serializer can clone but the schemas reject (a `Date`,
  a `Map`) still fails validation on the receiving side.
- A connector written in another language, or a host that speaks JSON text,
  cannot use this channel as is.

> **Unspecified.** A size limit for one message on this channel.

### Liveness

These deadlines are those of the existing implementations. They are host
policy, not protocol rules, but a connector should expect them:

| What                    | Value                                                                                     |
| ----------------------- | ----------------------------------------------------------------------------------------- |
| `initialize` deadline   | 15 s                                                                                      |
| `$/ping` interval       | 15 s after the previous answer                                                            |
| `$/ping` deadline       | 5 s; without an answer, the host stops the process                                        |
| `shutdown` grace period | 2 s                                                                                       |
| Stop after no call      | 10 min                                                                                    |
| Restarts                | at most 3 launches in 5 min; then the connector is marked broken until the user resets it |

A connector must therefore keep its event loop free enough to answer
`$/ping` within 5 seconds, even while a long call runs.

The host keeps the per-call listeners of `ai.delta` and `$/progress` only
until the call settles. A notification that arrives after the response is
dropped.

### Errors and faults

- On any protocol error reported by its peer once the connector is running,
  the host logs it, closes the peer (pending calls reject), and kills the
  connector process. A failed `initialize` (error, invalid result or
  deadline) also closes the peer and kills the process.
- The connector runtime ignores protocol errors reported by its own peer.
- When the connector process exits, the host closes the peer: pending calls
  reject with `INTERNAL_ERROR`.

### Shutdown

1. The host sends `shutdown` (no `params`), with a deadline of 2 seconds.
2. The connector runs its own shutdown code, answers `null`, then exits
   with code 0 about 20 ms later, so that the response can leave.
3. Whatever happened, the host then closes its peer and kills the process
   (`SIGKILL`).

Other ways a connector stops:

- **Host gone.** When the IPC channel disconnects (the host exited or
  crashed), the connector exits with code 0.
- **Host exit.** A process started by `fork` does not die with its parent,
  so the host kills every connector process still alive when it exits.
- **Ping, protocol error, idle.** See [Liveness](#liveness) and
  [Errors and faults](#errors-and-faults).

> **Unspecified.** What a connector does with messages received after
> `shutdown`, and the meaning of exit codes other than 0 and 70.
