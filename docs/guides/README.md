# Guides

Step-by-step guides, built on runnable code. Each excerpt is copied verbatim from the example
files, with only its leading indentation removed, and a test of the example fails when an
excerpt and its file drift apart.

| Guide                                             | What you build                                                                                                                                                           |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Write a minimal connector](minimal-connector.md) | A connector that serves the `ai.chat` family with a made-up echo model: `initialize`, `$/ping`, `shutdown`, `ai.listModels`, `ai.chat` with streaming, and cancellation. |
| [Write a minimal host](minimal-host.md)           | A host that judges a manifest, opens a session, serves `host.secrets.get`, receives `host.log`, calls the connector and stops it.                                        |

Both guides use the example package [`examples/minimal`](../../examples/minimal), which runs the
connector and the host from these guides against each other.

## Only the protocol package

The examples depend on [`@synaplug/protocol`](../../packages/protocol) and on `zod`, its peer
dependency, and on nothing else at run time. The examples spell out the protocol operations with the reference peer (`RpcPeer`).
See also the [SDK guide](../../packages/sdk) for the connector runtime.

## Not the real transport

To stay small and runnable anywhere, the examples run the host and the connector in the same
process, linked by an in-memory channel or by a `MessageChannel` of `node:worker_threads`. The
protocol does not depend on the channel: the same session runs unchanged over both.

A real connector runs in its own process, and reaches its host over a channel that the protocol
package does not define. What is specified, and how existing hosts start and talk to a
connector, is described in [Transport](../spec/transport.md).

## Run the examples

The examples need Node.js 22.18 or later: `pnpm start` runs the TypeScript sources directly.
From the root of the repository:

```sh
pnpm install
pnpm build
pnpm --filter @synaplug/example-minimal start
pnpm --filter @synaplug/example-minimal start --message-channel
pnpm --filter @synaplug/example-minimal test
```

`pnpm build` builds `@synaplug/protocol` first: the example imports the package as it is
published, from its `dist/` folder.

## Where to go next

- [Specification overview](../spec/overview.md)
- [Lifecycle and base messages](../spec/lifecycle.md)
- [The `ai.chat` family](../spec/ai-chat.md)
- [Host services](../spec/host-services.md)
- [Reference peer](../spec/reference-peer.md)
- [Connector manifest](../spec/manifest.md)
