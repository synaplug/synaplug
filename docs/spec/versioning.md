# Versioning and compatibility

The protocol carries two version numbers: the protocol number `SYNAPLUG_PROTOCOL` (`1`) and the
protocol API version `SYNAPLUG_PROTOCOL_API` (`1.2.0`). Each family of methods has its own integer
version, and the manifest and update feed formats have their own format identifiers. This page
defines these identifiers, lists what protocol 1.1 adds to 1.0 and what 1.2 adds to 1.1, says how to
move to 1.2, states the compatibility rule that the test suite enforces between versions, describes how the protocol is frozen, and gives the
version rule of the `@synaplug/protocol` npm package.

Source: [`protocol.ts`](../../packages/protocol/src/protocol.ts),
[`manifest.ts`](../../packages/protocol/src/manifest.ts),
[`imageGeneration.ts`](../../packages/protocol/src/imageGeneration.ts),
[`mockup.ts`](../../packages/protocol/src/mockup.ts),
[`feed/catalog.ts`](../../packages/protocol/src/feed/catalog.ts),
[`rpcPeer.ts`](../../packages/protocol/src/rpcPeer.ts). Tests:
[`protocolCompat.test.ts`](../../packages/protocol/test/protocolCompat.test.ts),
[`protocolFreeze.test.ts`](../../packages/protocol/test/protocolFreeze.test.ts). Frozen copies:
[`test/frozen/`](../../packages/protocol/test/frozen/).

Related pages: [lifecycle.md](lifecycle.md) (`initialize`), [manifest.md](manifest.md),
[feed.md](feed.md), [conformance.md](conformance.md), [limits.md](limits.md).

In the code, "core" names the host and "plugin" names the connector (`CORE_REQUESTS`,
`PLUGIN_REQUESTS`). This page says "host" and "connector".

## Version identifiers

| Symbol                  | Value             | Type                    | Where it appears                                                                                                                                                                                                                                                      |
| ----------------------- | ----------------- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SYNAPLUG_PROTOCOL`     | `1`               | number                  | `initialize` params `protocol` (a literal: any other value fails validation); `protocol` field of the frozen copies.                                                                                                                                                  |
| `SYNAPLUG_PROTOCOL_API` | `'1.2.0'`         | string (semver `x.y.z`) | `initialize` params `protocolVersion`; the default of `ManifestProduct.protocol` and `CatalogProduct.protocol`; the version a manifest `protocol` range or a catalog version `protocol` range must cover; the name of the generated file `protocol-v1.2.schema.json`. |
| `JSON_RPC_VERSION`      | `'2.0'`           | string                  | `jsonrpc` member of every message.                                                                                                                                                                                                                                    |
| `MANIFEST_FORMAT`       | `'synaplug/1'`    | string                  | `format` field of a manifest (a literal).                                                                                                                                                                                                                             |
| `CATALOG_FORMAT`        | `1`               | number                  | `format` field of a `catalog.json` feed (a literal).                                                                                                                                                                                                                  |
| `MOCKUP_FAMILY`         | `'design.mockup'` | string                  | Name of the `design.mockup` family.                                                                                                                                                                                                                                   |
| family version          | integer ≥ 1       | number                  | `capabilities[].version` of a manifest, `families[].version` of a catalog version and of the `initialize` result.                                                                                                                                                     |
| host API version        | string            | string                  | `initialize` params `product.api`, `ManifestProduct.api`, the `api` range of a manifest `products` entry. Defined by each host.                                                                                                                                       |
| runtime version         | string            | string                  | `initialize` result `sdkVersion`, at most 64 characters. Informational.                                                                                                                                                                                               |

### Protocol number and protocol API version

`SYNAPLUG_PROTOCOL_API` is a semantic version. Its major is `SYNAPLUG_PROTOCOL`; its minor is
bumped by every compatible addition (comment of `SYNAPLUG_PROTOCOL_API` in `protocol.ts`). Protocol
1.2 is therefore protocol number `1`, API version `1.2.0`, and is compatible with API versions
`1.1.0` and `1.0.0` in the sense of the [compatibility rule](#compatibility-rule).

> **Unspecified.** The meaning of the patch component of `SYNAPLUG_PROTOCOL_API` is not defined.
> The code has only ever used `.0`.

> **Unspecified.** The source gives two different accounts of what a breaking change bumps. The
> header of `protocol.ts` says it bumps the host's major API version (`ManifestProduct.api`); the
> header of `protocolFreeze.test.ts` says it bumps the major of `SYNAPLUG_PROTOCOL_API` and
> `SYNAPLUG_PROTOCOL`. No breaking change has been made, so neither rule has been applied.

### Announcing versions at `initialize`

The host sends the protocol number and, since 1.1, its protocol API version:

- `protocol` MUST be `1` (`z.literal(SYNAPLUG_PROTOCOL)`). The reference peer answers any other
  value with `INVALID_PARAMS` (`-32602`).
- `protocolVersion` is optional. Its pattern is `^\d{1,6}\.\d{1,6}\.\d{1,6}$`. When it is absent,
  the host implements API version `1.0.0` (comment of `initializeParamsSchema`).
- `families` lists family names, at most 16 strings of at most 64 characters, with no version.

A request from a 1.2 host:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "initialize",
  "params": {
    "protocol": 1,
    "protocolVersion": "1.2.0",
    "product": { "id": "test-host", "api": "1.0.0", "version": "1.4.0" },
    "locale": "en",
    "families": ["ai.chat"],
    "settings": {},
    "connections": []
  }
}
```

The connector answers with the families it serves, each with its version:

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

> **Unspecified.** The `initialize` result carries no protocol version: the host does not learn
> which API version the connector implements, except through the manifest's `protocol` range.

> **Unspecified.** No negotiation algorithm is defined. The code does not say what a connector
> does when `protocolVersion` names a version it does not know, how the `families` names of the
> request relate to the `families` of the result, or what the host does when the result omits a
> family it asked for or lists a family version it does not serve.

### Targeting a version from the manifest

A manifest says which hosts it serves with two optional fields, judged by `judgeCompatibility`
(called by `readManifest`, and by `servesProduct` for a catalog version):

1. `protocol`: a range of protocol API versions. When present, it MUST cover the protocol API
   version the host serves (`ManifestProduct.protocol`, default `SYNAPLUG_PROTOCOL_API`), or the
   manifest is refused with `protocol_not_covered`.
2. `products`: a record from host id to `{ "api": <range> }`. When the host is listed, the range
   MUST cover the host's API version (`ManifestProduct.api`), or the manifest is refused with
   `api_not_covered`. A host that is not listed is not a refusal.
3. When `protocol` is absent and the host is not listed, the manifest is refused with
   `product_not_listed`. This is the 1.0 rule, where `products` was required.

A range is `x.y.z` (exact), `^x.y.z`, `~x.y.z` or `>=x.y.z`, with 1 to 6 digits per component
and no prerelease. `rangeCovers(range, version)` computes:

| Range             | Covers `v` when                                         |
| ----------------- | ------------------------------------------------------- |
| `x.y.z`           | `v` equals `x.y.z`.                                     |
| `>=x.y.z`         | `v` is at least `x.y.z`.                                |
| `~x.y.z`          | `v` is at least `x.y.z`, with the same major and minor. |
| `^x.y.z`, `x > 0` | `v` is at least `x.y.z`, with the same major.           |
| `^0.y.z`, `y > 0` | `v` is at least `0.y.z`, with major `0` and minor `y`.  |
| `^0.0.z`          | `v` equals `0.0.z`.                                     |

The prerelease part of `v`, if any, is ignored by the comparison. A connector that serves any
protocol 1 host from API version 1.1 on declares `"protocol": "^1.1.0"`. Full manifest that does
so (its file hash is a placeholder):

```json
{
  "format": "synaplug/1",
  "id": "acme.llm",
  "version": "1.0.0",
  "publisher": { "id": "acme", "name": "Acme" },
  "name": { "en": "Acme LLM" },
  "protocol": "^1.1.0",
  "entry": { "runtime": "node", "main": "dist/main.js" },
  "capabilities": [{ "family": "ai.chat", "version": 1, "features": ["image-generation"] }],
  "connection": {
    "multiple": true,
    "fields": [{ "id": "apiKey", "type": "secret", "required": true, "label": { "en": "API key" } }]
  },
  "permissions": { "network": ["https://api.acme.example"], "oauth": false, "storage": false },
  "files": [
    {
      "path": "dist/main.js",
      "sha256": "0000000000000000000000000000000000000000000000000000000000000000",
      "size": 1024
    }
  ]
}
```

## Family versions

A family is a group of methods for one kind of service. Protocol 1.2 defines two families, both at
version `1`:

| Family                            | Version | Methods                                                                                                                                                                                                   |
| --------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ai.chat`                         | 1       | `ai.listModels`, `ai.testConnection`, `ai.probeModel`, `ai.chat`; since 1.1 `ai.generateImage`, `ai.editImage`; since 1.2 `ai.chatWithEffort`                                                             |
| `design.mockup` (`MOCKUP_FAMILY`) | 1       | `mockup.generate`, `mockup.edit`, `mockup.applyDesignSystem`, `mockup.newRemoteProject`, `mockup.recover`; since 1.1 `mockup.openTurn`, `mockup.importImage`, `mockup.testConnection`, `mockup.extension` |

A manifest declares each family it implements in `capabilities` (`{ family, version, features? }`,
1 to 16 entries). A host describes the families it serves as a map from name to version
(`ManifestProduct.families`). `readManifest` keeps the declarations whose version is EXACTLY the
version the host serves for that name, ignores the others, and refuses the manifest with
`no_known_family` when none is kept. Protocol 1.1 added methods to both families without changing
their version: optional parts of a family are selected by `features`, not by the family version.
Protocol 1.2 added `ai.chatWithEffort` without a feature: a connector advertises it in the
`initialize` result (`extendedReasoningEffort`).

| Family          | Features added in 1.1                                                                                         | Symbol                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `ai.chat`       | `image-generation` (enables `ai.generateImage`), `image-edit` (enables `ai.editImage`)                        | `AI_CHAT_IMAGE_FEATURES`                        |
| `design.mockup` | flags `turn`, `import-image`, `test-connection`; one value `extension:<name>` per provider-specific operation | `mockupCapabilitiesOf`, `MOCKUP_EXTENSION_NAME` |

See [images.md](images.md) and [design-mockup.md](design-mockup.md) for the feature grammars.

> **Unspecified.** No rule says when a family version is bumped, nor how a host that serves
> several versions of one family chooses among them: `ManifestProduct.families` holds a single
> version per family name.

## What protocol 1.1 adds to 1.0

The table below is the complete difference between two frozen copies,
`test/frozen/protocol-v1.0.frozen.json` (API 1.0) and `test/frozen/protocol-v1.1.frozen.json`
(API 1.1). Nothing was removed, no closed list changed, and no message gained a required field.
The method lists `CORE_NOTIFICATIONS`, `PLUGIN_REQUESTS` and `PLUGIN_NOTIFICATIONS` are unchanged.

| Kind           | Addition                                                                             | Where                                                                                                                                                                     |
| -------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Request        | `ai.generateImage`, `ai.editImage`                                                   | `CORE_REQUESTS`, family `ai.chat`                                                                                                                                         |
| Request        | `mockup.openTurn`, `mockup.importImage`, `mockup.testConnection`, `mockup.extension` | `CORE_REQUESTS`, family `design.mockup`                                                                                                                                   |
| Optional field | `protocolVersion`                                                                    | `initialize` params                                                                                                                                                       |
| Optional field | `text`, `imageGeneration`, `pricing`, `costPerCall`                                  | model capabilities, in the `ai.listModels` result (`models[].capabilities`), the `ai.probeModel` result (`capabilities`) and the `ai.chat` params (`capabilities.values`) |
| Optional field | `extraSources`                                                                       | `ai.listModels` result (`models[]`) and `ai.chat` params (`capabilities`)                                                                                                 |
| Optional field | `priceUsd`                                                                           | `ai.chat` result `usage`                                                                                                                                                  |
| Optional field | `deadlineAt`                                                                         | `mockup.generate` and `mockup.edit` params                                                                                                                                |
| Optional field | `screenType`, `designTokens`                                                         | `files` of a delivered outcome of `mockup.generate`, `mockup.edit` and `mockup.recover`                                                                                   |
| Optional field | `providerNote`, `htmlNote`                                                           | delivered result of `mockup.recover`                                                                                                                                      |
| Optional field | `reason`                                                                             | failed result of `mockup.recover`                                                                                                                                         |
| Manifest field | `protocol` (optional)                                                                | manifest root                                                                                                                                                             |
| Manifest field | `products` becomes optional (it was required)                                        | manifest root                                                                                                                                                             |
| Manifest field | `files`, `processes`, `env` (optional)                                               | manifest `permissions`                                                                                                                                                    |
| Feature        | `image-generation`, `image-edit`                                                     | `ai.chat` declaration                                                                                                                                                     |
| Feature        | `turn`, `import-image`, `test-connection`, `extension:<name>`                        | `design.mockup` declaration                                                                                                                                               |

Feature strings are not part of the frozen copies: `capabilities[].features` is a list of strings
of at most 64 characters in both versions.

Version 1.1 also changed the meaning of two existing manifest fields, without changing their
schema: `permissions.storage` is informational only (a connector is always given its own data
folder), and `products` narrows `protocol` instead of being the only compatibility rule.

## What protocol 1.2 adds to 1.1

The table below is the complete difference between `test/frozen/protocol-v1.1.frozen.json` (API 1.1)
and `test/frozen/protocol-v1.frozen.json` (API 1.2). Nothing was removed, no closed list changed, and
no message gained a required field. The manifest, the notifications and the requests of the connector
are unchanged.

| Kind           | Addition                  | Where                              | Proposal                                                        |
| -------------- | ------------------------- | ---------------------------------- | --------------------------------------------------------------- |
| Request        | `ai.chatWithEffort`       | `CORE_REQUESTS`, family `ai.chat`  | [0001](../proposals/0001-reasoning-effort.md)                   |
| Optional field | `reportedReasoningEffort` | `ai.chatWithEffort` result         | [pull request 22](https://github.com/synaplug/synaplug/pull/22) |
| Optional field | `extendedReasoningEffort` | `initialize` result                | [0001](../proposals/0001-reasoning-effort.md)                   |
| Optional field | `reasoningEffortLevels`   | `ai.listModels` result, `models[]` | [0001](../proposals/0001-reasoning-effort.md)                   |
| Optional field | `evidence`                | `ai.listModels` result, `models[]` | [0002](../proposals/0002-model-evidence.md)                     |

### Moving to 1.2

A 1.1 peer keeps working with a 1.2 peer, in both directions, with no change. Nothing has to be
migrated at once.

| Host | Connector | What happens                                                                                             |
| ---- | --------- | -------------------------------------------------------------------------------------------------------- |
| 1.1  | 1.2       | The host drops the new members and keeps using `ai.chat` and the capabilities.                           |
| 1.2  | 1.1       | Nothing is advertised: the host does not send `ai.chatWithEffort`, and reads the capabilities as before. |
| 1.2  | 1.2       | The host can ask for any listed level, and tells what is known about a model from what is estimated.     |

For a connector:

1. Update `@synaplug/protocol` and `@synaplug/sdk`. Keep `"protocol": "^1.1.0"` in the manifest as long
   as the connector still serves a 1.1 host. `^1.2.0` excludes 1.1 hosts, and nothing in 1.2 requires it.
2. To offer explicit levels, implement `chatWithEffort` and give `reasoningEffortLevels` for each
   model. Return the level the provider reports in `reportedReasoningEffort`: the SDK fails the call
   when it differs from the request.
3. To say what is known, add `evidence`. Leave out what is not known, instead of repeating the
   estimates of `capabilities`. The SDK lowers `capabilities` to what the evidence allows.

For a host:

1. Update `@synaplug/protocol` and `@synaplug/host`. A host that gives `protocol` in its own
   description (`ManifestProduct.protocol`) to `@synaplug/host` changes it to `1.2.0` or leaves it out.
2. Call `ai.listModels` in the session before `ai.chatWithEffort`, and again after
   `connections.changed`. Show the failure when a level is refused, and do not retry with another one.
   Present a level as confirmed only when `reportedReasoningEffort` equals it.
3. When an entry has `evidence`, read it with `evidenceSupport` and `evidenceLimit` instead of the
   capabilities.

To go back, reinstall the previous versions: the messages of 1.2 leave nothing behind in a 1.1 peer. A
host that stored evidence or levels ignores them.

An implementation that reads the JSON Schema files changes the name of the protocol file, from
`protocol-v1.1.schema.json` to `protocol-v1.2.schema.json`. The package ships only the file of its own
version.

## Compatibility rule

An older peer validates every message against its own schemas, and a message that fails them is a
fault (header of `protocol.ts`). Two facts make additions possible:

- message objects are not strict. A zod `z.object` drops the keys it does not define, and the
  generated JSON Schemas of the messages set no `additionalProperties: false`. An older peer
  therefore ignores a field it does not know;
- a request method that a peer does not accept is answered with `METHOD_NOT_FOUND` (`-32601`),
  which the caller can handle.

From this, the header of `protocol.ts` states the rule, and `protocolCompat.test.ts` enforces it
against the frozen 1.0 and 1.1 copies:

| Change                                                                                                                | Compatible | Reason                                                                           |
| --------------------------------------------------------------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------- |
| A new request method                                                                                                  | yes        | An older peer answers `METHOD_NOT_FOUND`.                                        |
| A new optional field in a message object                                                                              | yes        | An older peer drops it.                                                          |
| A new key in a record with free-form keys (`extraSources`)                                                            | yes        | An older peer accepts any key of the pattern.                                    |
| A new value of a bounded string used instead of a closed list (image `size`, `quality`, `outputFormat`, `background`) | yes        | These fields are patterns, not lists, on purpose.                                |
| A new value in a closed list (`enum`)                                                                                 | no         | An older peer refuses the value.                                                 |
| A changed constant (`const`, `z.literal`)                                                                             | no         | An older peer refuses the value.                                                 |
| A new required field                                                                                                  | no         | An older peer's messages lack it.                                                |
| A removed method                                                                                                      | no         | Callers of an older version get `METHOD_NOT_FOUND`.                              |
| A new key in a record with closed keys (`sources`)                                                                    | no         | An older peer refuses the key (the test checks that the 1.0 oracle does).        |
| A new notification                                                                                                    | no         | The reference peer treats a notification it does not accept as a protocol error. |
| A new field in a strict object (manifest, catalog)                                                                    | no         | Strict objects refuse unknown fields.                                            |

### What the test checks

`protocolCompat.test.ts` loads `test/frozen/protocol-v1.0.frozen.json` and
`test/frozen/protocol-v1.1.frozen.json`, whose JSON Schemas (draft 2020-12, generated from the zod
schemas of these versions) stand for older peers, and runs them with ajv. It checks that:

1. no 1.0 or 1.1 method disappears: each of their four method lists is contained in the current one;
2. for every 1.0 and 1.1 request (params and result) and notification, walking both JSON Schemas path by
   path, at every path present in both: `enum` is unchanged, `const` is unchanged, and `required`
   gains no field;
3. the manifest gains no required field (only this part of the walk applies to the manifest);
4. sample 1.0 messages (`initialize` params and result, `ai.listModels` result, `ai.chat` params
   and result, `ai.probeModel` result) pass the current schemas and the 1.0 oracle;
5. sample 1.1 messages that use the new fields pass the current schemas and the 1.0 oracle, and sample
   1.2 messages pass the current schemas and both oracles, with no error;
6. the oracle refuses a model entry whose `sources` has a key outside the 1.0 list, as the current
   schema does;
7. a 1.0 manifest stays valid for the 1.0 oracle and for `readManifest`; a manifest that uses
   `protocol` is valid for `readManifest` and refused by the 1.0 oracle.

> **Known limitation.** The walk compares only `enum`, `const` and `required`. Narrowing a bound
> (`maxLength`, `maximum`, `maxItems`), tightening a pattern or changing a type is not reported by
> this test, although a 1.0 message may then fail the new schema. Such a change is still caught by
> the freeze test as a difference to review.

> **Known limitation.** The manifest is strict, so compatibility of the manifest holds in one
> direction only: a 1.0 manifest is valid for a 1.1 host, but a manifest that uses a 1.1 field
> (`protocol`, `permissions.files`, `permissions.processes`, `permissions.env`) or omits
> `products` is invalid for a 1.0 host. The test records this as intended: a host that does not
> know `protocol` cannot judge the compatibility it expresses.

### Capability sources across versions

The origin of each model capability is tracked in two records:

- `sources` has CLOSED keys, the six capabilities of 1.0 (`SOURCED_CAPABILITY_FIELDS_V1`:
  `contextWindow`, `maxOutput`, `vision`, `tools`, `forcedToolChoice`, `reasoning`). This list is
  frozen: a new key would be refused by a 1.0 peer;
- `extraSources` (1.1) has free-form keys (pattern `^[a-zA-Z][a-zA-Z0-9]{0,63}$`, at most 32 keys)
  and carries the capabilities tracked since 1.1: `imageGeneration`, `text`, `pricing`,
  `costPerCall`. An unknown key is ignored on read.

`SOURCED_CAPABILITY_FIELDS` lists all ten. `wireCapabilitySources` splits a merged view for the
wire (1.0 keys in `sources`, other known keys in `extraSources`, unknown keys dropped), and
`capabilitySourcesOf` merges them back, `sources` winning over `extraSources`. A model entry as a
1.1 connector sends it in an `ai.listModels` result:

```json
{
  "models": [
    {
      "id": "acme-image-1",
      "displayName": "Acme Image 1",
      "capabilities": {
        "contextWindow": 8000,
        "maxOutput": 1000,
        "vision": false,
        "tools": "no",
        "forcedToolChoice": "no",
        "reasoning": false,
        "promptCache": false,
        "streaming": false,
        "text": false,
        "imageGeneration": {
          "sizes": ["1024x1024"],
          "qualities": [],
          "outputFormats": ["png"],
          "supportsTransparency": false,
          "supportsEdit": false,
          "supportsMultipleOutputs": false,
          "maxImagesPerCall": 1,
          "approxLatencySeconds": 20
        }
      },
      "origin": "declared",
      "sources": { "tools": "declared" },
      "extraSources": { "imageGeneration": "declared", "text": "declared" }
    }
  ]
}
```

A 1.0 peer validates this entry: it drops `text`, `imageGeneration` and `extraSources`, and keeps
the rest.

> **Known limitation.** Some closed lists are frozen with values that reflect their first use.
> For example, the `language` of a `design.mockup` request and of `mockup.openTurn` accepts only
> `fr` and `en`; adding a language is a breaking change under this rule.

## Freeze

`protocolFreeze.test.ts` freezes the current protocol. It builds a snapshot:

```text
{
  protocol:      SYNAPLUG_PROTOCOL,
  methods:       { coreRequests, coreNotifications, pluginRequests, pluginNotifications },
  requests:      { <method>: { params: <JSON Schema>, result: <JSON Schema> } },
  notifications: { <method>: <JSON Schema> },
  manifest:      <JSON Schema of manifestSchema>
}
```

where each JSON Schema is `z.toJSONSchema(schema, { unrepresentable: 'any', io: 'input' })`, and
compares it with `test/frozen/protocol-v1.frozen.json`. Any difference fails the test. It also
checks that the keys of `REQUEST_SCHEMAS` are exactly `CORE_REQUESTS` and `PLUGIN_REQUESTS`, and
that the keys of `NOTIFICATION_SCHEMAS` are exactly `CORE_NOTIFICATIONS` and
`PLUGIN_NOTIFICATIONS`.

The procedure for a change:

1. A compatible addition (one that passes `protocolCompat.test.ts`) is frozen by rewriting the
   current copy, once the copy of the previous minor version is kept beside it as an oracle: run the test with the environment variable `SYNAPLUG_FREEZE=write`, which writes
   the snapshot to `protocol-v1.frozen.json` before comparing. The minor of
   `SYNAPLUG_PROTOCOL_API` is bumped.
2. A breaking change bumps the major version (see the box under
   [Protocol number and protocol API version](#protocol-number-and-protocol-api-version)).

The copies have different roles:

| File                                    | Content                        | Role                                                                                                                                                            |
| --------------------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `test/frozen/protocol-v1.0.frozen.json` | The 1.0 snapshot.              | An oracle of `protocolCompat.test.ts`. It is never rewritten.                                                                                                   |
| `test/frozen/protocol-v1.1.frozen.json` | The 1.1 snapshot.              | An oracle of `protocolCompat.test.ts`. It is never rewritten.                                                                                                   |
| `test/frozen/protocol-v1.frozen.json`   | The current snapshot, API 1.2. | The reference of `protocolFreeze.test.ts`, rewritten with `SYNAPLUG_FREEZE=write`. Also compared with `schemas/protocol-v1.2.schema.json` by `schemas.test.ts`. |

> **Known limitation.** The freeze compares JSON Schemas, so it does not see a change to a bound
> that is only a zod refinement or custom check: the 25 MiB image bound (`imageBytesSchema`), the
> total image sizes, the serialized sizes of the `design.mockup` objects, the 32-key bound of
> `extraSources`, the distinct levels of `reasoningEffortLevels`, and the path and name rules of the manifest. See
> [limits.md](limits.md#bounds-that-the-json-schemas-do-not-carry).

> **Known limitation.** The current copy is named `protocol-v1.frozen.json` while it holds API
> 1.2. The file name does not change with the minor version.

The update feed format is not part of the snapshot. Its rule is different: `catalogSchema` is
strict, and a new shape of `catalog.json` goes through `format + 1` (`CATALOG_FORMAT`), which older
hosts refuse without applying anything (header of `feed/catalog.ts`). `schemas.test.ts` keeps
`schemas/catalog-v1.schema.json` identical to what the current zod schema produces.

## npm package version

The package `@synaplug/protocol` is at version `1.2.0`. Its version follows the protocol API
version: the major and minor of the package are those of `SYNAPLUG_PROTOCOL_API`, and the patch
is used for fixes to the package that do not change the protocol (documentation, typings,
helpers, the reference peer). A package `1.2.x` therefore implements protocol API `1.2.0`, and a
compatible protocol addition is released as a new minor of the package.

> **Unspecified.** No test checks that the package version and `SYNAPLUG_PROTOCOL_API` agree.
