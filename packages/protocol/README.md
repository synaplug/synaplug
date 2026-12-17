# @synaplug/protocol

The reference definition of the Synaplug connector protocol, version 1.2: the JSON-RPC
messages a host and a connector exchange, a reference JSON-RPC peer, the `synaplug/1`
manifest, the permission model, and the signed update feed format.

Every message is defined as a [zod](https://zod.dev) schema. A host and a connector both
validate every message they receive against these schemas; a message that fails them is a
fault. The same definitions ship as JSON Schema files for implementations in other languages.

The package is pure: it imports `zod` and its own files only, and touches no environment API
(no network, no disk, no clock, no randomness, no timer). The tests guard this rule.

## Install

```sh
npm install @synaplug/protocol zod
```

- `zod` is a peer dependency: `^4.3.4`.
- Node.js 22 or later. The package is ESM only, with TypeScript types included.

## Entry points

`@synaplug/protocol`:

| Module           | Contents                                                                                                                                                                                                |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JSON-RPC         | `classifyRpcMessage`, the envelope schemas, `RPC_ERRORS` (JSON-RPC 2.0 codes plus `REQUEST_CANCELLED`, `PROVIDER_ERROR`, `HOST_REFUSED`, `NOT_IMPLEMENTED`), message builders.                          |
| Protocol         | `SYNAPLUG_PROTOCOL`, `SYNAPLUG_PROTOCOL_API`, the method lists by direction, `REQUEST_SCHEMAS` and `NOTIFICATION_SCHEMAS` (params and result of every method), the `ai.chat` family, `PROTOCOL_LIMITS`. |
| Image generation | `ai.generateImage` and `ai.editImage` (protocol 1.1), a capability of an `ai.chat` model.                                                                                                               |
| Model evidence   | `evidenceSupport`, `evidenceLimit`, `evidenceWithFindings`, `effortLevelsOf` and `entryWithinEvidence` (protocol 1.2): how to read what a connector knows about a model.                                |
| Mockups          | The `design.mockup` family.                                                                                                                                                                             |
| Manifest         | `manifestSchema`, `readManifest`, `judgeCompatibility`, `rangeCovers`, `isNewerVersion`.                                                                                                                |
| Permissions      | `permissionsSchema`, `permissionLevelOf`, and the consent helpers (`consentScopeOf`, `needsConsent`, `consentCovers`).                                                                                  |
| Pricing          | `estimateChatCost`.                                                                                                                                                                                     |
| Peer             | `RpcPeer` and `RpcCallError`.                                                                                                                                                                           |

`@synaplug/protocol/feed`: the signed `catalog.json` feed format (`catalogSchema`,
`readCatalog`, `judgeCatalog`, `planUpdates`, URL admission rules) and the updates a
third-party connector declares in the `updates` field of its manifest (`readUpdateDeclaration`,
`feedSignatureUrl`, `judgeKeyContinuity`, `planThirdPartyUpdate`). A connector does not need
this entry point; a host that installs or updates connectors does.

## Examples

### Validate a message

```ts
import { REQUEST_SCHEMAS, classifyRpcMessage, type RequestMethod } from '@synaplug/protocol';

function check(raw: unknown): string {
  const message = classifyRpcMessage(raw);
  if (message === null) return 'not a JSON-RPC 2.0 message';
  if (message.kind !== 'request') return message.kind;
  const { method, params } = message.message;
  if (!Object.hasOwn(REQUEST_SCHEMAS, method)) return `unknown method: ${method}`;
  const parsed = REQUEST_SCHEMAS[method as RequestMethod].params.safeParse(params);
  return parsed.success ? `valid ${method} request` : `invalid params for ${method}`;
}

console.log(
  check({ jsonrpc: '2.0', id: 1, method: 'ai.listModels', params: { connectionId: 'main' } }),
);
// valid ai.listModels request
console.log(check({ jsonrpc: '2.0', id: 2, method: 'ai.listModels', params: {} }));
// invalid params for ai.listModels
console.log(check([{ jsonrpc: '2.0', id: 3, method: '$/ping' }]));
// not a JSON-RPC 2.0 message (batches are not accepted)
```

### Read a manifest

`readManifest` checks the manifest strictly (an unknown field makes it invalid), then checks that
it serves the host, that it declares at least one family the host knows, and that its entry point
is listed in `files`. The host describes itself; the package knows no host.

```ts
import { readManifest, type ManifestProduct } from '@synaplug/protocol';

const host: ManifestProduct = { id: 'example-host', api: '1.0.0', families: { 'ai.chat': 1 } };

const manifest = {
  format: 'synaplug/1',
  id: 'acme.llm',
  version: '1.0.0',
  publisher: { id: 'acme', name: 'Acme' },
  name: { en: 'Acme LLM' },
  protocol: '^1.1.0',
  entry: { runtime: 'node', main: 'dist/main.js' },
  capabilities: [{ family: 'ai.chat', version: 1, features: ['image-generation'] }],
  connection: {
    multiple: false,
    fields: [{ id: 'apiKey', type: 'secret', required: true, label: { en: 'API key' } }],
  },
  permissions: { network: ['https://api.example.org'], oauth: false, storage: true },
  files: [{ path: 'dist/main.js', sha256: 'a'.repeat(64), size: 10 }],
};

const verdict = readManifest(manifest, host);
if (verdict.ok) console.log(verdict.families); // [ { family: 'ai.chat', version: 1 } ]

console.log(readManifest({ ...manifest, protocol: '^2.0.0' }, host));
// { ok: false, refusal: { reason: 'protocol_not_covered', wanted: '^2.0.0', protocol: '1.2.0' } }
```

### Run a peer

`RpcPeer` is the same on both sides. It only knows its channel: you give it a `send` function
and hand it every received message with `receive`. It has no timer; a call's deadline is the
caller's business, through an `AbortSignal`.

```ts
import {
  CORE_NOTIFICATIONS,
  CORE_REQUESTS,
  PLUGIN_NOTIFICATIONS,
  PLUGIN_REQUESTS,
  RpcPeer,
} from '@synaplug/protocol';

// Two peers wired back to back in memory; a real host and connector put a channel in between.
const connector: RpcPeer = new RpcPeer({
  send: (message) => queueMicrotask(() => host.receive(message)),
  accepts: { requests: CORE_REQUESTS, notifications: CORE_NOTIFICATIONS },
  newAbortController: () => new AbortController(),
});
const host: RpcPeer = new RpcPeer({
  send: (message) => queueMicrotask(() => connector.receive(message)),
  accepts: { requests: PLUGIN_REQUESTS, notifications: PLUGIN_NOTIFICATIONS },
  newAbortController: () => new AbortController(),
  onProtocolError: (detail) => console.error('connector fault:', detail),
});

connector.handle('$/ping', () => ({ ok: true }));
console.log(await host.request('$/ping', undefined)); // { ok: true }
```

### Read an update feed

```ts
import { judgeCatalog, readCatalog } from '@synaplug/protocol/feed';

// `raw` is the feed AFTER its detached Ed25519 signature was verified over its exact bytes.
const raw: unknown = {
  format: 1,
  serial: 7,
  publishedAt: '2026-11-01T00:00:00Z',
  expiresAt: '2027-01-01T00:00:00Z',
  plugins: [
    {
      id: 'acme.llm',
      name: { en: 'Acme LLM' },
      publisher: { id: 'acme', name: 'Acme' },
      versions: [
        {
          version: '1.0.0',
          protocol: '^1.1.0',
          families: [{ family: 'ai.chat', version: 1 }],
          size: 10,
          sha256: 'a'.repeat(64),
          url: 'https://example.org/acme.llm-1.0.0.synaplug',
          withdrawn: false,
        },
      ],
    },
  ],
};

const reading = readCatalog(raw);
if (reading.ok) {
  const now = Date.parse('2026-12-01T00:00:00Z');
  console.log(judgeCatalog(reading.catalog, { now, lastSerialSeen: 6 })); // { ok: true }
  console.log(judgeCatalog(reading.catalog, { now, lastSerialSeen: 8 }));
  // { ok: false, reason: 'serial_rollback' }
}
```

The package does not verify signatures: signature checks need a crypto API, and the package uses
none. Verify the signature first, then read the feed.

## JSON Schema files

The package ships JSON Schema files (draft 2020-12) under `schemas/`, generated from the zod
schemas:

| File                                                   | Contents                                                                                                    |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `@synaplug/protocol/schemas/protocol-v1.2.schema.json` | Every method and notification, the JSON-RPC envelope, the error codes and the `data` of a `PROVIDER_ERROR`. |
| `@synaplug/protocol/schemas/manifest-v1.schema.json`   | The `synaplug/1` manifest.                                                                                  |
| `@synaplug/protocol/schemas/catalog-v1.schema.json`    | The update feed (`catalog.json`, format 1).                                                                 |

In the protocol file, `$defs` holds `<method>.params` and `<method>.result` for every request,
`<method>.params` for every notification, the method lists by direction (`methods.*`), the
envelope (`jsonrpc.*`), `jsonrpc.errorCode` and `providerErrorData`. A `/` in a method name is
written `~1` in a JSON Pointer: `#/$defs/$~1ping.result`.

```js
import { Ajv2020 } from 'ajv/dist/2020.js';
import protocol from '@synaplug/protocol/schemas/protocol-v1.2.schema.json' with { type: 'json' };

const ajv = new Ajv2020({ strict: true, validateFormats: false });
ajv.addSchema(protocol, 'protocol');
const listModelsParams = ajv.getSchema('protocol#/$defs/ai.listModels.params');
console.log(listModelsParams({ connectionId: 'main' })); // true
console.log(listModelsParams({})); // false
```

The zod schemas remain the reference. Some of their rules (refinements, such as the path rules of
the manifest) cannot be expressed in JSON Schema, and an empty schema `{}` stands for a value JSON
Schema cannot describe: bytes carried as a `Uint8Array` (images and mockup files), or params that
must be omitted (`$/ping`, `shutdown`).

## Versioning

Two version numbers are involved:

- **The protocol API version**, `SYNAPLUG_PROTOCOL_API` (`1.2.0`), is a semantic version whose
  major is the protocol number, `SYNAPLUG_PROTOCOL` (`1`). A compatible addition (an optional
  field, or a new request method, which an older peer answers with `METHOD_NOT_FOUND`) bumps the
  minor. An extra value in a closed list, a new required field or a new notification is a
  breaking change: an older peer would reject the message. Which version a breaking change bumps
  is not settled: the header of `src/protocol.ts` names the host's major API version, while
  `test/protocolFreeze.test.ts` and GOVERNANCE.md name the majors of `SYNAPLUG_PROTOCOL_API` and
  `SYNAPLUG_PROTOCOL`. No breaking change has been made yet. The meaning of the patch component is unspecified too. A manifest targets a range of this
  version through its `protocol` field.
- **The package version** follows semver. Its major and minor are those of the protocol API
  version it implements: `1.2.x` implements protocol 1.2. A patch release never changes the
  shape of a message or of the manifest.

The message and manifest shapes are frozen: the package tests compare them with committed
copies, and any difference fails. A change to the protocol goes through the project's proposal
process. The
[versioning page of the specification](https://github.com/synaplug/synaplug/blob/main/docs/spec/versioning.md)
gives the complete rules and their open points.

## Links

- [Repository](https://github.com/synaplug/synaplug)
- [Specification](https://github.com/synaplug/synaplug/tree/main/docs/spec)
- [Changelog](https://github.com/synaplug/synaplug/blob/main/CHANGELOG.md)
- [Contributing](https://github.com/synaplug/synaplug/blob/main/CONTRIBUTING.md)
- [Security policy](https://github.com/synaplug/synaplug/blob/main/SECURITY.md)

## License

[MIT](LICENSE), Copyright (c) 2026 The Synaplug Authors.
