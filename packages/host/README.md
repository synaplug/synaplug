# @synaplug/host

Run a trusted, signed Synaplug 1.2 or 1.1 chat connector in a Node.js process. Use Node.js 22.18 or
later with the peers `@synaplug/protocol` 1.2 and `zod` 4.3.4 or later in the 4.x series.
TypeScript users need the Node.js types. The SDK is only a development dependency.

## Verify and open a session

Supply a public Ed25519 key from a trusted source, the publisher it represents and a product
description. Each key can sign every connector under its publisher prefix. The application
must review the connector id, version and permissions before accepting a session. Pin the
expected package digest in the application if the policy requires a specific build.

```js
import { openConnector } from '@synaplug/host';

export async function listModels(bytes, publicKey) {
  const session = await openConnector(bytes, {
    product: { id: 'test-host', api: '1.0.0', families: { 'ai.chat': 1 } },
    version: '1.0.0',
    keys: new Map([['example', { publisher: 'acme', publicKey }]]),
    connections: [{ id: 'local', name: 'Local', settings: {}, secretsSet: [] }],
    approve: ({ manifest, network }) =>
      manifest.id === 'acme.echo' &&
      manifest.version === '1.0.0' &&
      network === 'denied' &&
      !manifest.permissions.storage,
  });
  try {
    return await session.call(
      'ai.listModels',
      { connectionId: 'local' },
      {
        signal: AbortSignal.timeout(5000),
      },
    );
  } finally {
    await session.stop();
  }
}
```

`inspectPackage(bytes, { product, keys })` reads a preview without running code.
`openConnector` verifies the archive again and passes a detached preview to `approve`.
Only an explicit true allows launch. A `PackageError` carries a refusal reason.
Use `@synaplug/sdk/pack` to build the ZIP. Its signature callback must return JSON with
`alg` set to `ed25519`, a trusted `keyId` and `sig`, the standard base64 signature over
the exact manifest bytes. Keep all private keys outside the host and the connector.

The archive may contain only the manifest, signature and listed files. The host checks file
sizes and SHA-256 digests. Limits are 60 MiB compressed, 50 MiB expanded, 500 entries,
and a 100-to-1 expansion limit above 1 MiB per file.

## Execution and trust

- Use trusted code. Node permissions are a safeguard, not a security boundary. The host
  rejects extra file, process and environment grants and OAuth. Code gets a read-only
  package directory and a temporary writable data directory. No data persists across
  sessions. The application owns installation, storage, key revocation and restarts.
- On runtimes that support `--allow-net`, the host grants it only for a nonempty network
  declaration approved by the caller. Older runtimes allow network access even with an
  empty declaration. The preview reports the effective permission. The example above
  refuses unrestricted access. Enforce destination limits outside Node, even for
  `loopback` or a list of origins.
- Only assign connections that can share a process. Use a separate session for each
  trust boundary. Keep secret values out of settings. Optional `secrets.get` and
  `secrets.set` receive the verified connector id, connection id and declared field.
  Check authorisation on every access. Stop the session when access changes.
  The optional diagnostic callback receives only host lifecycle codes. Treat provider
  errors, output and progress messages as untrusted and potentially sensitive.
- The host negotiates `ai.chat` v1. It exposes `ai.listModels`, `ai.testConnection`,
  `ai.probeModel`, `ai.chat` and `ai.chatWithEffort`. Each call accepts a signal, `onDelta` and `onProgress`.
  It awaits callbacks in order before resolving. A handler failure, more than 256 pending
  callbacks or more than 4,194,304 buffered UTF-16 code units cancels the call.
  An already running callback must observe cancellation itself. A deadline is recommended.
- `ai.chatWithEffort` needs a connector that advertises it and a level that the last
  `ai.listModels` of the same session gives for the model. Otherwise the host refuses the call
  before sending it, with a `PackageError` whose reason is `effort_not_supported` or
  `effort_not_listed`. It never falls back on `ai.chat` or on another level. A result whose
  `reportedReasoningEffort` differs from the requested level is refused with `effort_mismatch`.
- Heartbeats detect a stalled process. `stop()` requests shutdown and waits for cleanup.
  `closed` settles after cleanup even on an unexpected exit. The host never retries a call.

## License

[MIT](LICENSE)
