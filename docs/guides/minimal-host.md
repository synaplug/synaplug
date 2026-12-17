# Write a minimal host

This guide builds a host that runs one connector: it reads the connector's manifest and judges
it, opens a session, serves the connector's requests for secrets, receives its logs, calls it,
and stops it.

The host uses the protocol package alone: [`@synaplug/protocol`](../../packages/protocol) and
`zod`, its peer dependency. The full code is in
[`examples/minimal/src/host.ts`](../../examples/minimal/src/host.ts). The connector at the other
end is the subject of [Write a minimal connector](minimal-connector.md), and
[`examples/minimal/src/demo.ts`](../../examples/minimal/src/demo.ts) runs the two together.

In the example, the host and the connector run in the same process, linked by one of the two
channels of [`examples/minimal/src/transport.ts`](../../examples/minimal/src/transport.ts). A
real host starts each connector in its own process; that transport is described in
[Transport](../spec/transport.md).

## What the host does

| Message            | Direction         | In this example                                                  |
| ------------------ | ----------------- | ---------------------------------------------------------------- |
| `initialize`       | host to connector | Sent first, with a deadline.                                     |
| `$/ping`           | host to connector | Sent on demand, with a deadline.                                 |
| `ai.listModels`    | host to connector | Sent on demand.                                                  |
| `ai.chat`          | host to connector | Sent on demand, with a per-call delta listener and abort signal. |
| `$/cancelRequest`  | host to connector | Sent by the reference peer when a call's signal is aborted.      |
| `shutdown`         | host to connector | Sent last, with a deadline; the host then closes the channel.    |
| `host.secrets.get` | connector to host | Served for the secret fields of this connector's connections.    |
| `host.log`         | connector to host | Handed to a callback.                                            |
| `ai.delta`         | connector to host | Routed to the `ai.chat` call it names.                           |

## 1. Describe the host

The protocol knows no host: each host describes itself, and passes that description to every
check. This one serves the `ai.chat` family at version 1:

```ts
export const EXAMPLE_HOST: ManifestProduct = {
  id: 'example-host',
  api: '1.0.0',
  families: { 'ai.chat': 1 },
};
```

Without a `protocol` field, `ManifestProduct` stands for a host that serves the protocol version
of the package, `SYNAPLUG_PROTOCOL_API` (`1.2.0`).

## 2. Read and judge the manifest

The host reads the manifest as plain data, and checks nothing itself:

```ts
export async function loadManifest(file: URL): Promise<unknown> {
  return JSON.parse(await readFile(file, 'utf-8'));
}
```

`openSession` then judges it with `readManifest`, before anything is sent to the connector:

```ts
// 1. Judge the manifest before anything is sent.
const verdict = readManifest(options.manifest, EXAMPLE_HOST);
if (!verdict.ok) throw new ManifestRefusedError(verdict.refusal);
const { manifest } = verdict;
const secretFields = new Set(
  manifest.connection.fields.filter((field) => field.type === 'secret').map((field) => field.id),
);
```

`readManifest` validates the manifest against the strict `synaplug/1` schema, checks that its
protocol range covers the host's protocol version, keeps the families the host knows at the
right version, and checks the list of files. On refusal, `verdict.refusal.reason` says why
(`invalid`, `protocol_not_covered`, `no_known_family`, and others): the example wraps it in an
error.

```ts
export class ManifestRefusedError extends Error {
  readonly refusal: ManifestRefusal;
  constructor(refusal: ManifestRefusal) {
    super(`manifest refused: ${refusal.reason}`);
    this.name = 'ManifestRefusedError';
    this.refusal = refusal;
  }
}
```

The rules are described in [Connector manifest](../spec/manifest.md#readmanifest).

## 3. The peer

The host creates its `RpcPeer`, tells it which messages it may **receive** (the connector's
requests and notifications, `PLUGIN_REQUESTS` and `PLUGIN_NOTIFICATIONS`), and plugs it into
the channel:

```ts
const deltaListeners = new Map<RpcId, (delta: DeltaParams) => void>();
const peer: RpcPeer = new RpcPeer({
  send: (message) => options.transport.send(message),
  // What this side may RECEIVE: the calls and notifications a connector sends.
  accepts: { requests: PLUGIN_REQUESTS, notifications: PLUGIN_NOTIFICATIONS },
  newAbortController: () => new AbortController(),
  // A message that breaks the protocol means the connector is faulty: stop it.
  onProtocolError: (detail) => stop(`connector fault: ${detail}`),
});
options.transport.onMessage((message) => peer.receive(message));
options.transport.onClose(() => peer.close('channel closed'));

function stop(reason: string): void {
  peer.close(reason);
  options.transport.close();
}
```

The peer only reports a protocol error; deciding what follows is up to the host. This one stops
the session. `peer.close` rejects every pending call, and closing the channel ends the
connector's side as well.

## 4. Serve the connector

The connector asks for secrets with `host.secrets.get`. The host answers only for a secret field
of the manifest, and only for one of this connector's connections; anything else is refused
with `HOST_REFUSED` (`-32002`):

```ts
peer.handle('host.secrets.get', ({ connectionId, field }) => {
  const connection = options.connections.find((candidate) => candidate.id === connectionId);
  // Only a secret field of one of this connector's connections.
  if (!connection || !secretFields.has(field))
    throw new RpcCallError({ code: RPC_ERRORS.HOST_REFUSED, message: 'secret refused' });
  return { value: connection.secrets[field] ?? null };
});
peer.on('host.log', (entry) => options.onLog?.(entry));
// A delta belongs to the `ai.chat` call whose id it carries; a late one is dropped.
peer.on('ai.delta', (delta) => deltaListeners.get(delta.id)?.(delta));
```

When the host answers `null` rather than refusing is not specified by the protocol; refusing a
field that is not a secret is a choice of this example (see
[Host services](../spec/host-services.md)).

The peer validates each notification before calling its handler, so `entry` and `delta` are
already checked. A notification the host accepts but does not handle, such as `$/progress`, is
dropped.

## 5. Open the session

The host sends `initialize`. The connections go out as connection views: their settings, and the
names of the secrets the host holds, never the values. The host gives the call a deadline,
because the reference peer has no timer:

```ts
const connections: ConnectionView[] = options.connections.map((connection) => ({
  id: connection.id,
  name: connection.name,
  settings: connection.settings ?? {},
  // The names of the secrets the host holds, never their values.
  secretsSet: Object.keys(connection.secrets).filter((field) => secretFields.has(field)),
}));
let initialized: InitializeResult;
try {
  initialized = await peer.request(
    'initialize',
    {
      protocol: SYNAPLUG_PROTOCOL,
      protocolVersion: SYNAPLUG_PROTOCOL_API,
      product: { id: EXAMPLE_HOST.id, api: EXAMPLE_HOST.api, version: '0.1.0' },
      locale: 'en',
      families: verdict.families.map(({ family }) => family),
      settings: {},
      connections,
    },
    AbortSignal.timeout(timeoutMs),
  );
} catch (error) {
  stop('initialize failed');
  throw error;
}
if (!initialized.families.some(({ family, version }) => family === 'ai.chat' && version === 1)) {
  stop('ai.chat v1 not served');
  throw new Error('the connector does not serve ai.chat v1');
}
```

The host asks for the families that `readManifest` kept, and checks that the connector agreed to
serve `ai.chat` v1. The protocol does not define this negotiation further (see
[Version negotiation](../spec/lifecycle.md#version-negotiation)): these checks are the example's
choice.

## 6. Call the connector

`$/ping` and `ai.listModels` are plain requests:

```ts
    async ping() {
      await peer.request('$/ping', undefined, AbortSignal.timeout(timeoutMs));
    },

    async listModels(connectionId) {
      const { models } = await peer.request('ai.listModels', { connectionId });
      return models;
    },
```

`ai.chat` needs two more things: a listener for its `ai.delta` stream, and a way to cancel it.

```ts
    async chat(params, { signal, onDelta } = {}) {
      let callId: RpcId | undefined;
      try {
        return await peer.request('ai.chat', params, signal, (id) => {
          // Called before the request is sent, so no delta can arrive first.
          callId = id;
          if (onDelta) deltaListeners.set(id, onDelta);
        });
      } finally {
        if (callId !== undefined) deltaListeners.delete(callId);
      }
    },
```

- The fourth argument of `peer.request` receives the request's `id` before the request is sent.
  The host files the delta listener under that `id`, and removes it once the call settles: a
  delta that arrives later is dropped.
- Aborting `signal` cancels the call: the peer sends `$/cancelRequest` and rejects the call at
  once with `REQUEST_CANCELLED` (`-32800`). The connector's own answer, when it comes, is
  ignored.
- The result has already been checked against `chatResultSchema` by the peer.

A conversation, as the demo runs it:

```ts
const result = await session.chat(
  {
    connectionId: 'main',
    model: 'echo-1',
    request: {
      systemPrompt: 'Repeat the user.',
      messages: [{ role: 'user', content: [{ type: 'text', text: 'Hello from the host' }] }],
      stream: true,
    },
  },
  { onDelta: (delta) => console.log(`ai.delta ${JSON.stringify(delta.text)}`) },
);
```

To cancel, pass a signal and abort it:

```ts
const controller = new AbortController();
const cancelled = session.chat(chatParams('never answered'), { signal: controller.signal });
controller.abort();
await expect(cancelled).rejects.toMatchObject({ code: RPC_ERRORS.REQUEST_CANCELLED });
```

## 7. Stop the connector

```ts
    async shutdown() {
      try {
        await peer.request('shutdown', undefined, AbortSignal.timeout(timeoutMs));
      } finally {
        stop('session ended');
      }
    },
```

The host closes its peer and the channel whatever the answer. Once the channel is closed, the
connector's peer closes too, and a later call on the session is rejected at once. What a real
host does to stop a connector process is described in [Transport](../spec/transport.md#shutdown).

## 8. Choose a channel

The host and the connector only see this interface, from
[`transport.ts`](../../examples/minimal/src/transport.ts):

```ts
export interface Transport {
  /** Sends one message to the other end. Throws once the channel is closed. */
  send(message: unknown): void;
  /** Sets the function that receives every message from the other end, in order. */
  onMessage(listener: (message: unknown) => void): void;
  /** Adds a function called once, when either end closes the channel. */
  onClose(listener: () => void): void;
  /** Closes the channel, for both ends. Closing twice does nothing. */
  close(): void;
}
```

The file has two implementations:

- `createMemoryChannel()` passes each message through `JSON.stringify` and `JSON.parse`, and
  delivers it in a later microtask;
- `createMessageChannelPair()` uses the two ports of a `MessageChannel` from
  `node:worker_threads`, which copy each message with the structured clone algorithm.
  `portTransport(port)` works with any `MessagePort`, including one handed to a worker thread.

The demo picks one or the other, and nothing else changes:

```ts
const useMessageChannel = process.argv.includes('--message-channel');
const channel = useMessageChannel ? createMessageChannelPair() : createMemoryChannel();
```

```sh
pnpm --filter @synaplug/example-minimal start
pnpm --filter @synaplug/example-minimal start --message-channel
```

The two channels carry this example's messages equally well. They are not equivalent for every
method: a message that holds bytes (`ai.generateImage`, `ai.editImage`, part of `design.mockup`)
cannot travel as JSON text. See [Binary values](../spec/transport.md#binary-values).

## The tests

[`examples/minimal/test/session.test.ts`](../../examples/minimal/test/session.test.ts) runs this
host against the example connector over each channel, and checks every message sent on the
channel against the package's schemas. It also checks that the host refuses a manifest before
sending anything:

```ts
const opening = openSession({ manifest, transport: pair.host, connections: CONNECTIONS });
await expect(opening).rejects.toBeInstanceOf(ManifestRefusedError);
await expect(opening).rejects.toMatchObject({ refusal: { reason } });
expect(log).toEqual([]);
```

## What this host leaves out

- starting the connector process, its environment and its permissions, described in
  [Transport](../spec/transport.md) and [Permissions](../spec/permissions.md);
- opening and verifying a signed `.synaplug` package;
- a ping schedule, restarts and an idle stop;
- `connections.changed`, `host.secrets.set`, `$/progress` and `host.netlog`;
- prefixing the model ids, and routing calls between several connectors.
