# Synaplug

Synaplug is an open standard for connectors: small programs that give a host application access
to an external service, such as a model provider or a design service.

- A connector is distributed as a `.synaplug` package file, described by a `synaplug/1`
  manifest: its identity, the protocol versions or hosts it serves, its capabilities, its
  connection fields, its permissions and the digest of each of its files. Hosts learn about
  connector versions from signed update feeds.
- The host runs each connector in its own process.
- Host and connector exchange JSON-RPC 2.0 messages. Every message is validated against the
  protocol schemas on both sides, and an invalid message is a fault.

The current protocol version is **1.2**. It defines the `ai.chat` family (chat, with an explicit
reasoning effort when a model offers it, model listing, connection test, model probing, image generation and editing) and the `design.mockup` family.

## Project status

The protocol is published as the `@synaplug/protocol` package. The [connector SDK](packages/sdk)
and [Node.js host](packages/host) are available in this workspace.

## The protocol package

[`@synaplug/protocol`](packages/protocol) holds the reference definition of the protocol:

- the JSON-RPC envelope, the error codes and the schema of every method and notification;
- `RpcPeer`, a reference JSON-RPC peer that both a host and a connector can use;
- the `synaplug/1` manifest, the permission model and cost estimation;
- the signed update feed format, in the separate `@synaplug/protocol/feed` entry point;
- JSON Schema files, for implementations in other languages.

It is an ESM package for Node.js 22 or later, with `zod` 4 as its only (peer) dependency.

```sh
npm install @synaplug/protocol zod
```

Validate an incoming message:

```ts
import { REQUEST_SCHEMAS, classifyRpcMessage } from '@synaplug/protocol';

const line = '{"jsonrpc":"2.0","id":1,"method":"ai.listModels","params":{"connectionId":"main"}}';

const message = classifyRpcMessage(JSON.parse(line)); // null: not a JSON-RPC 2.0 message
if (message?.kind === 'request' && message.message.method === 'ai.listModels') {
  const params = REQUEST_SCHEMAS['ai.listModels'].params.safeParse(message.message.params);
  console.log(params.success); // true
}
```

The [package README](packages/protocol/README.md) has more examples: reading a manifest, running
a peer, reading an update feed, and using the JSON Schema files.

## Documentation

Start with the [documentation index](docs/README.md): it lists the specification pages in
reading order, the guides, the proposals, the API reference and the coverage table.

- [Specification](docs/spec/): the normative description of the protocol, starting with the
  [overview](docs/spec/overview.md).
- [Guides](docs/guides/)
- [Protocol proposals](docs/proposals/)
- [API reference](docs/api/), generated from the source code
- [Changelog](CHANGELOG.md)

The code of `packages/protocol` is the source of truth: where the documentation and the code
disagree, the code wins, and the difference is a documentation bug.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before you open a pull
request: every commit must carry a `Signed-off-by` line (Developer Certificate of Origin), and
the protocol changes only through the [proposal process](GOVERNANCE.md).

- [Code of conduct](CODE_OF_CONDUCT.md)
- [Governance](GOVERNANCE.md)
- [Security policy](SECURITY.md): report vulnerabilities privately, never in a public issue.

## License

[MIT](LICENSE), Copyright (c) 2026 The Synaplug Authors.
