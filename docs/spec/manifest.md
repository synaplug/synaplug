# Connector manifest (`synaplug/1`)

Every connector package carries a manifest in the `synaplug/1` format. The manifest names the connector and its publisher, lists the package files with their hashes, gives the entry point and its runtime, states which protocol and host API versions it serves, declares the families it implements, the settings and secrets of a connection, the permissions it needs and, for a third-party connector, where its updates come from. This page defines each field, the order in which `readManifest` judges a manifest, and the version range syntax used by `judgeCompatibility`, `rangeCovers` and `isNewerVersion`.

Source: [`manifest.ts`](../../packages/protocol/src/manifest.ts), [`permissions.ts`](../../packages/protocol/src/permissions.ts), [`protocol.ts`](../../packages/protocol/src/protocol.ts) (`localizedTextSchema`, `SYNAPLUG_PROTOCOL_API`), [`feed/thirdPartyUpdates.ts`](../../packages/protocol/src/feed/thirdPartyUpdates.ts) (`readUpdateDeclaration`). JSON Schema: [`schemas/manifest-v1.schema.json`](../../packages/protocol/schemas/manifest-v1.schema.json).

Related pages: [Overview](overview.md), [Permissions](permissions.md), [Update feeds](feed.md), [Host services](host-services.md), [The `ai.chat` family](ai-chat.md), [Image generation and editing](images.md).

## Terminology

The code names the two peers "core" and "plugin": "core" is the host application, "plugin" is the connector (for example `PluginPermissions`, or the `pluginId` argument of `publisherOf`). This page uses "host" and "connector" in prose and keeps the code identifiers unchanged.

The reference implementation is the `@synaplug/protocol` package. Where this page says that a manifest MUST satisfy a rule, `readManifest` refuses a manifest that does not.

## Reading rules

- The manifest is a JSON object validated by `manifestSchema`. Every object of the manifest is **strict**: the manifest itself, `publisher`, each value of `products`, `entry`, each item of `capabilities`, `connection`, each item of `connection.fields`, `permissions`, each item of `permissions.files`, `updates` and each item of `files`. A field that the schema does not define makes the whole manifest invalid (`readManifest` returns the refusal `invalid`).
- The records `name`, `description`, `connection.fields[].label` and `products` accept any key that satisfies their key constraint.
- The schema defines **no default value**. An optional field that is absent stays absent in the parsed manifest.
- `MANIFEST_FORMAT` is the format identifier, `'synaplug/1'`.

## Complete example

This manifest is valid against `manifestSchema` and against `schemas/manifest-v1.schema.json`. `readManifest` accepts it for a host whose description is `{ "id": "example-host", "api": "1.0.0", "families": { "ai.chat": 1 } }`. The hashes and the public key are placeholders.

```json
{
  "format": "synaplug/1",
  "id": "acme.llm",
  "version": "1.2.0",
  "publisher": { "id": "acme", "name": "Acme" },
  "name": { "en": "Acme LLM", "fr": "Acme LLM" },
  "description": { "en": "Chat and image models served by the Acme API." },
  "protocol": "^1.1.0",
  "products": { "example-host": { "api": "^1.0.0" } },
  "entry": { "runtime": "node", "main": "dist/main.js" },
  "capabilities": [
    { "family": "ai.chat", "version": 1, "features": ["image-generation", "image-edit"] }
  ],
  "connection": {
    "multiple": true,
    "fields": [
      {
        "id": "baseUrl",
        "type": "url",
        "required": false,
        "label": { "en": "API address" },
        "default": "https://api.example.org/v1"
      },
      { "id": "apiKey", "type": "secret", "required": true, "label": { "en": "API key" } },
      {
        "id": "timeoutSeconds",
        "type": "number",
        "required": false,
        "label": { "en": "Timeout (seconds)" },
        "default": 60
      }
    ]
  },
  "permissions": {
    "network": ["https://api.example.org"],
    "oauth": false,
    "storage": true,
    "files": [{ "path": "~/.config/acme", "access": "read" }],
    "env": ["LANG"]
  },
  "updates": {
    "url": "https://example.org/acme.llm/feed.json",
    "publicKey": "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8="
  },
  "files": [
    {
      "path": "dist/main.js",
      "sha256": "59bf402b2f54f09d438c23e40bbb2fa114747c655195925bad659e7c3bdbaeb1",
      "size": 48213
    },
    {
      "path": "dist/chunk-models.js",
      "sha256": "18a99237f635f1802af110fb5a0b7192b5ea6528bf1d98d83756c8535bb991f3",
      "size": 9120
    },
    {
      "path": "assets/icon.png",
      "sha256": "00c9279511683bc7ff0803222acc996c5b64a8668b624e7fedd31080627ee007",
      "size": 2048
    }
  ]
}
```

The smallest manifest a protocol 1.1 host accepts has one capability, no connection field, and only the three required permissions:

```json
{
  "format": "synaplug/1",
  "id": "acme.minimal",
  "version": "0.1.0",
  "publisher": { "id": "acme", "name": "Acme" },
  "name": { "en": "Acme minimal" },
  "protocol": "^1.1.0",
  "entry": { "runtime": "node", "main": "main.js" },
  "capabilities": [{ "family": "ai.chat", "version": 1 }],
  "connection": { "multiple": false, "fields": [] },
  "permissions": { "network": [], "oauth": false, "storage": false },
  "files": [
    {
      "path": "main.js",
      "sha256": "59bf402b2f54f09d438c23e40bbb2fa114747c655195925bad659e7c3bdbaeb1",
      "size": 1024
    }
  ]
}
```

## Top-level fields

| Field          | Type                             | Required | Constraints                                                                                                                  |
| -------------- | -------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `format`       | string                           | yes      | The literal `"synaplug/1"` (`MANIFEST_FORMAT`).                                                                              |
| `id`           | string                           | yes      | Pattern `^[a-z0-9][a-z0-9-]{0,31}\.[a-z0-9][a-z0-9-]{0,47}$`. See [Identifier](#identifier-and-publisher).                   |
| `version`      | string                           | yes      | Pattern `^(\d{1,6})\.(\d{1,6})\.(\d{1,6})(?:-([0-9A-Za-z.-]{1,64}))?$`. See [Version](#version).                             |
| `publisher`    | object                           | yes      | Strict. See [Identifier and publisher](#identifier-and-publisher).                                                           |
| `name`         | localized text                   | yes      | See [Localized text](#localized-text).                                                                                       |
| `description`  | localized text                   | no       | See [Localized text](#localized-text).                                                                                       |
| `protocol`     | string                           | no       | A range, pattern `^(\^\|~\|>=)?(\d{1,6})\.(\d{1,6})\.(\d{1,6})$`. See [Compatibility](#compatibility-protocol-and-products). |
| `products`     | record of host id to `{ api }`   | no       | See [Compatibility](#compatibility-protocol-and-products).                                                                   |
| `entry`        | object                           | yes      | Strict. See [Entry point and files](#entry-point-and-files).                                                                 |
| `capabilities` | array of capability declarations | yes      | 1 to 16 items. See [Families and capabilities](#families-and-capabilities).                                                  |
| `connection`   | object                           | yes      | Strict. See [Connection settings and secrets](#connection-settings-and-secrets).                                             |
| `permissions`  | object                           | yes      | `permissionsSchema`. See [Permissions](permissions.md).                                                                      |
| `updates`      | object                           | no       | Strict. See [Update declaration](#update-declaration).                                                                       |
| `files`        | array of file entries            | yes      | 1 to 500 items. See [Entry point and files](#entry-point-and-files).                                                         |

## Identifier and publisher

`id` has the form `<publisher>.<name>`: a first part of 1 to 32 characters and a second part of 1 to 48 characters, both made of lowercase ASCII letters, digits and `-`, and each starting with a letter or a digit. The id contains exactly one `.`.

`publisherOf(pluginId)` returns the part of an id before its first `.`: `publisherOf('acme.llm')` is `'acme'`.

| Field            | Type   | Required | Constraints                          |
| ---------------- | ------ | -------- | ------------------------------------ |
| `publisher.id`   | string | yes      | Pattern `^[a-z0-9][a-z0-9-]{0,31}$`. |
| `publisher.name` | string | yes      | 1 to 128 characters.                 |

`OFFICIAL_PUBLISHER` is the reserved publisher id, `'synaplug'`, for connectors signed with the official key. In this package the reserved publisher has one effect: `readUpdateDeclaration` refuses the `updates` declaration of a manifest whose id has the publisher part `synaplug` (see [Update declaration](#update-declaration)).

> **Known limitation.** Neither `manifestSchema` nor `readManifest` checks that `publisher.id` equals `publisherOf(id)`: a manifest with `"id": "acme.llm"` and `"publisher": { "id": "other", ... }` is accepted.

> **Unspecified.** The package does not say which key is "the official key", how a host checks that a connector of the reserved publisher is signed with it, or what a host does with a reserved id on an unsigned package.

> **Known limitation.** `publisherOf` assumes the id contains a `.`. On a string without one it returns the string without its last character (`publisherOf('acme')` is `'acm'`). Ids that pass `manifestSchema` always contain a `.`.

## Version

`version` is `MAJOR.MINOR.PATCH`, each part 1 to 6 decimal digits, optionally followed by `-` and a prerelease label of 1 to 64 characters among `0-9`, `A-Z`, `a-z`, `.` and `-`. Build metadata (`+…`) is not accepted.

Versions are compared by `isNewerVersion` (see [Version ranges](#version-ranges)).

> **Known limitation.** Leading zeros are accepted (`01.0.0`) and compare as numbers. The prerelease label is accepted but ignored by every comparison of this package: `1.0.0-beta` and `1.0.0` are equal for `isNewerVersion`, and `rangeCovers('^1.1.0', '1.1.0-rc.1')` is `true`.

## Localized text

`name`, `description` and `connection.fields[].label` use `localizedTextSchema`: a JSON object whose keys are strings of 2 to 8 characters and whose values are strings of at most 512 characters.

```json
{ "en": "Acme LLM", "fr": "Acme LLM", "pt-BR": "Acme LLM" }
```

> **Unspecified.** The schema does not say that keys are language tags, which tag a host chooses for display, or which entry it falls back to when the user's language is missing.

> **Known limitation.** An empty object (`"name": {}`) and empty strings (`"name": { "en": "" }`) are accepted, so a manifest can have no displayable name. Keys are not checked beyond their length.

## Entry point and files

| Field           | Type   | Required | Constraints                                         |
| --------------- | ------ | -------- | --------------------------------------------------- |
| `entry.runtime` | string | yes      | The literal `"node"`.                               |
| `entry.main`    | string | yes      | A plain relative path (below), 1 to 240 characters. |

Each item of `files` (1 to 500 items):

| Field    | Type    | Required | Constraints                                         |
| -------- | ------- | -------- | --------------------------------------------------- |
| `path`   | string  | yes      | A plain relative path (below), 1 to 240 characters. |
| `sha256` | string  | yes      | Pattern `^[0-9a-f]{64}$` (lowercase hexadecimal).   |
| `size`   | integer | yes      | 0 to 52,428,800 (50 MiB).                           |

A **plain relative path** is a string of 1 to 240 characters that:

- does not start with `/`;
- contains no `\`;
- has no empty segment, no `.` segment and no `..` segment when split on `/` (so `a//b`, `./a` and `a/` are refused);
- is in Unicode Normalization Form C (NFC).

A path that breaks one of these rules is refused with the message `expected a plain relative path`.

After the schema and the compatibility checks, `readManifest` checks the list of files:

1. Two entries whose paths are equal after `toLowerCase()` are a duplicate: the refusal is `duplicate_file`, with `path` set to the later entry as written. `dist/main.js` and `DIST/main.js` are duplicates.
2. `entry.main` MUST be equal, character for character, to the `path` of one entry of `files`; otherwise the refusal is `entry_not_listed`. This comparison is case-sensitive.

> **Unspecified.** This package does not define the `.synaplug` package format, its signature, or how a host checks that the package content matches `files[].sha256` and `files[].size`. Nor does it say whether the package may contain files that `files` does not list.

> **Unspecified.** `entry.runtime` admits only `"node"`. The Node.js version, the command line used to start the entry point, and the transport between host and connector are not defined by the manifest.

> **Known limitation.** Apart from `/`, `\`, the segment rules and NFC, any character is accepted in a path, including `:` (`C:/x.js` is a valid relative path).

## Compatibility: `protocol` and `products`

| Field                 | Type   | Required            | Constraints                                        |
| --------------------- | ------ | ------------------- | -------------------------------------------------- |
| `protocol`            | string | no                  | A range (see [Version ranges](#version-ranges)).   |
| `products`            | object | no                  | Keys: pattern `^[a-z][a-z0-9-]{0,31}$` (host ids). |
| `products.<host>.api` | string | yes (in each value) | A range. The value object is strict.               |

`protocol` is the range of the protocol API that the connector serves (for example `^1.1.0`). `products` names hosts and, for each, the range of that host's own API that the connector serves.

The host describes itself with a `ManifestProduct`; the package knows no host:

| Field      | Type                             | Required | Meaning                                                                                                                                                         |
| ---------- | -------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`       | string                           | yes      | The host id, looked up in `products`.                                                                                                                           |
| `api`      | string                           | yes      | The host's own connector API version: a version matching the manifest `version` pattern (prerelease ignored).                                                   |
| `families` | record of family name to version | yes      | The families the host serves, each at one version.                                                                                                              |
| `protocol` | string                           | no       | The protocol API version the host serves, a version matching the manifest `version` pattern (prerelease ignored). Default: `SYNAPLUG_PROTOCOL_API` (`'1.2.0'`). |

`judgeCompatibility(declared, product)` takes the `protocol` and `products` fields of a manifest (or of a catalog version) and returns `{ ok: true }` or `{ ok: false, refusal }`. It applies these rules in order:

1. Let `served` be `product.protocol`, or `SYNAPLUG_PROTOCOL_API` when absent. If `declared.protocol` is present and `rangeCovers(declared.protocol, served)` is false, the refusal is `{ reason: 'protocol_not_covered', wanted: <declared.protocol>, protocol: <served> }`.
2. If `declared.products` has an entry for `product.id` and `rangeCovers(entry.api, product.api)` is false, the refusal is `{ reason: 'api_not_covered', wanted: <entry.api>, api: <product.api> }`.
3. If `declared.protocol` is absent and `declared.products` has no entry for `product.id`, the refusal is `{ reason: 'product_not_listed' }`.
4. Otherwise the result is `{ ok: true }`.

So `protocol`, when present, decides on its own; a host listed in `products` narrows it with its own API range; a host that is not listed is not refused. Without `protocol`, the host MUST be listed (the protocol 1.0 rule).

| `protocol`     | host listed in `products` | Result                                         |
| -------------- | ------------------------- | ---------------------------------------------- |
| covers         | no                        | accepted                                       |
| covers         | yes, covers `api`         | accepted                                       |
| covers         | yes, does not cover `api` | `api_not_covered`                              |
| does not cover | any                       | `protocol_not_covered`                         |
| absent         | yes, covers `api`         | accepted (`product.protocol` is not consulted) |
| absent         | yes, does not cover `api` | `api_not_covered`                              |
| absent         | no                        | `product_not_listed`                           |

`CompatibilityVerdict` is the type of this result; its refusal is one of the three `ManifestRefusal` variants above.

Compatibility with protocol 1.0 readers: in protocol 1.0, `products` was required, `protocol` did not exist, and `permissions` had only `network`, `oauth` and `storage`. Because the manifest is read strictly, a 1.0 reader refuses a manifest that uses `protocol` or the newer permissions, while a manifest written for 1.0 stays valid for a 1.1 reader (`test/protocolCompat.test.ts`).

> **Unspecified.** The package does not relate `ManifestProduct.id` and `ManifestProduct.api` to the `product` object that a host sends in `initialize`, and does not say how a host chooses its id. A host id that does not match `^[a-z][a-z0-9-]{0,31}$` can never be listed in `products`.

> **Known limitation.** If `product.api` or `product.protocol` does not match the manifest `version` pattern, `rangeCovers` returns false and the manifest is refused as `api_not_covered` or `protocol_not_covered`. A prerelease suffix is accepted and ignored: a host whose `api` is `1.0.0-rc.1` is covered by `^1.0.0`.

## Version ranges

A range matches `^(\^|~|>=)?(\d{1,6})\.(\d{1,6})\.(\d{1,6})$`: an optional operator followed by a base version `x.y.z`. There is no prerelease, no build metadata, no whitespace, no wildcard and no combination of ranges.

`rangeCovers(range, version)` returns true when `version` falls within `range`. It returns false when `range` does not match the range syntax, or when `version` does not match the `version` pattern of the manifest. The prerelease label of `version` is ignored. Otherwise, with `base` the version of the range, and versions compared by major, then minor, then patch:

| Operator | Covers `version` when                                                                                                                           |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| none     | `version` equals `base`.                                                                                                                        |
| `>=`     | `version` is at least `base`.                                                                                                                   |
| `~`      | `version` is at least `base`, with the same major and minor.                                                                                    |
| `^`      | `version` is at least `base`, and: same major if `base.major > 0`; else same minor (major 0) if `base.minor > 0`; else `version` equals `base`. |

Examples, from `test/manifest.test.ts`:

| Call                              | Result  |
| --------------------------------- | ------- |
| `rangeCovers('^1.0.0', '1.4.2')`  | `true`  |
| `rangeCovers('^1.2.0', '1.1.9')`  | `false` |
| `rangeCovers('^1.0.0', '2.0.0')`  | `false` |
| `rangeCovers('^0.3.0', '0.3.9')`  | `true`  |
| `rangeCovers('^0.3.0', '0.4.0')`  | `false` |
| `rangeCovers('~1.2.0', '1.2.7')`  | `true`  |
| `rangeCovers('~1.2.0', '1.3.0')`  | `false` |
| `rangeCovers('>=1.0.0', '7.0.0')` | `true`  |
| `rangeCovers('1.0.0', '1.0.0')`   | `true`  |
| `rangeCovers('1.0.0', '1.0.1')`   | `false` |
| `rangeCovers('garbage', '1.0.0')` | `false` |

`isNewerVersion(a, b)` returns true when `a` is strictly newer than `b`, comparing major, then minor, then patch as numbers (`1.10.0` is newer than `1.9.0`). It returns false when either string does not match the `version` pattern. The prerelease label is ignored: `isNewerVersion('1.0.0', '1.0.0-beta')` is false.

## Families and capabilities

`capabilities` lists the families the connector implements (1 to 16 items). Each item is strict:

| Field      | Type             | Required | Constraints                                                                                                         |
| ---------- | ---------------- | -------- | ------------------------------------------------------------------------------------------------------------------- |
| `family`   | string           | yes      | Pattern `^[a-z][a-z0-9]*(?:\.[a-z][a-zA-Z0-9]*)+$`, at most 64 characters (for example `ai.chat`, `design.mockup`). |
| `version`  | integer          | yes      | Greater than 0.                                                                                                     |
| `features` | array of strings | no       | At most 64 items, each at most 64 characters.                                                                       |

`readManifest` keeps the declarations for which `product.families[family]` is exactly equal to `version`, in declaration order, and returns them as `families: Array<{ family, version }>`. Declarations of a family the host does not serve, or at another version, are ignored. If none is kept, the refusal is `no_known_family`.

`features` is not interpreted by `readManifest`. Each family defines its own features:

- `ai.chat`: `AI_CHAT_IMAGE_FEATURES` (`image-generation`, `image-edit`) enables the image methods ([Image generation and editing](images.md), [`imageGeneration.ts`](../../packages/protocol/src/imageGeneration.ts)).
- `design.mockup`: `mockupCapabilitiesOf(features)` reads the feature grammar of that family and refuses an unknown feature ([`mockup.ts`](../../packages/protocol/src/mockup.ts)).

> **Known limitation.** The same family can be declared twice: `readManifest` does not refuse it, and a repeated declaration that the host serves appears twice in `families`.

> **Unspecified.** The package does not say how a host treats a connector that declares one family at two different versions, or features that the family does not define (outside `design.mockup`, whose reader refuses them).

## Connection settings and secrets

| Field                 | Type    | Required | Constraints                                 |
| --------------------- | ------- | -------- | ------------------------------------------- |
| `connection.multiple` | boolean | yes      |                                             |
| `connection.fields`   | array   | yes      | At most 32 items (`connectionFieldSchema`). |

Each item of `connection.fields` is strict:

| Field      | Type                      | Required | Constraints                                          |
| ---------- | ------------------------- | -------- | ---------------------------------------------------- |
| `id`       | string                    | yes      | Pattern `^[a-zA-Z][a-zA-Z0-9_]{0,63}$`.              |
| `type`     | string                    | yes      | One of `text`, `secret`, `url`, `number`, `boolean`. |
| `required` | boolean                   | yes      |                                                      |
| `label`    | localized text            | yes      | See [Localized text](#localized-text).               |
| `default`  | string, number or boolean | no       | A string has at most 4,096 characters.               |

In the protocol messages, a connection is shown to the connector as a `connectionViewSchema` object: `settings` holds the values of the non-secret fields declared in `connection.fields`, and `secretsSet` holds the names of the secret fields for which the host has a stored value. The connector reads and writes secret values with the `host.secrets.get` and `host.secrets.set` requests ([Host services](host-services.md), [`protocol.ts`](../../packages/protocol/src/protocol.ts)).

> **Unspecified.** The meaning of `connection.multiple` is not defined by this package. Nor is the effect of `required`, the validation a host applies to a `url` or `number` value, or whether a `default` applies to a `secret` field.

> **Known limitation.** The schema does not check that `default` matches `type` (a `number` field may have a string default), and does not refuse two fields with the same `id`.

## Permissions

`permissions` is the `permissionsSchema` object: `network`, `oauth` and `storage` (required), and `files`, `processes` and `env` (optional). Its fields, its refusals, the computed level and the user's consent are defined in [Permissions](permissions.md).

## Update declaration

`updates` (optional, `updateDeclarationSchema`) tells a host where to find updates for a third-party connector:

| Field       | Type   | Required | Constraints                                                                                                         |
| ----------- | ------ | -------- | ------------------------------------------------------------------------------------------------------------------- |
| `url`       | string | yes      | 1 to 1,024 characters.                                                                                              |
| `publicKey` | string | yes      | Pattern `^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]=$`: a raw 32-byte Ed25519 public key in standard base64 with padding. |

`readManifest` checks only this shape. The `@synaplug/protocol/feed` entry point judges the declaration with `readUpdateDeclaration(manifest, { allowLoopback })`, which returns, in this order:

1. `{ kind: 'none' }` when the manifest has no `updates` field;
2. `{ kind: 'invalid', reason: 'official_publisher' }` when the id's publisher is `OFFICIAL_PUBLISHER` (official connectors follow the catalog instead);
3. `{ kind: 'invalid', reason: 'shape' }` when `updates` does not match the table above;
4. `{ kind: 'invalid', reason: 'url' }` when `acceptThirdPartyUrl` refuses `url`: it accepts an `https` URL to a public host name, and an `http` URL on the loopback interface only when `allowLoopback` is true (test setups);
5. `{ kind: 'declared', declaration }` otherwise.

The feed at `url` has the format of the catalog (`catalog.json`) and lists only this connector; its detached Ed25519 signature is at `<url>.sig` (`feedSignatureUrl`). The key is pinned at first installation: `judgeKeyContinuity` refuses an update whose manifest declares another key, and an update whose manifest no longer declares `updates` is accepted and stops further updates. These rules are described in [Update feeds](feed.md) and defined in [`feed/thirdPartyUpdates.ts`](../../packages/protocol/src/feed/thirdPartyUpdates.ts) and [`feed/catalog.ts`](../../packages/protocol/src/feed/catalog.ts).

> **Known limitation.** `readManifest` accepts a manifest whose `updates` field `readUpdateDeclaration` refuses: an `http` URL, a URL to a private address, or a declaration in a connector of the reserved publisher. The two checks are independent: accepting a manifest does not accept its update declaration.

## `readManifest`

```ts
function readManifest(raw: unknown, product: ManifestProduct): ManifestVerdict;

type ManifestVerdict =
  | { ok: true; manifest: SynaplugManifest; families: Array<{ family: string; version: number }> }
  | { ok: false; refusal: ManifestRefusal };
```

`readManifest` judges a decoded manifest (`raw`, the result of `JSON.parse`) for one host and stops at the first refusal. The checks run in this order:

| Order | Check                                                                  | Refusal (`ManifestRefusal`)                            |
| ----- | ---------------------------------------------------------------------- | ------------------------------------------------------ |
| 1     | `raw` matches `manifestSchema`.                                        | `{ reason: 'invalid', issues: string[] }`              |
| 2     | `judgeCompatibility`: the `protocol` range covers the served protocol. | `{ reason: 'protocol_not_covered', wanted, protocol }` |
| 3     | `judgeCompatibility`: the host's entry in `products` covers its API.   | `{ reason: 'api_not_covered', wanted, api }`           |
| 4     | `judgeCompatibility`: `protocol` is present or the host is listed.     | `{ reason: 'product_not_listed' }`                     |
| 5     | At least one declared family is served at the declared version.        | `{ reason: 'no_known_family' }`                        |
| 6     | No two `files` paths are equal ignoring case.                          | `{ reason: 'duplicate_file', path }`                   |
| 7     | `entry.main` is the `path` of one entry of `files`.                    | `{ reason: 'entry_not_listed' }`                       |

On success, `manifest` is the parsed manifest (`SynaplugManifest`) and `families` the kept family declarations.

`issues` holds at most 20 entries, each of the form `<path>: <message>`, where `<path>` is the dotted path of the faulty value (`files.0.path`) or `(root)` for the manifest object itself (for example `(root): Unrecognized key: "extra"`).

> **Unspecified.** The text of each issue comes from the schema library and from the refinement messages of this package (for example `expected a plain relative path`). The package does not say whether these texts are stable, nor in which order issues are listed when there are more than 20.

## Exported symbols

From `@synaplug/protocol` (`manifest.ts`): `MANIFEST_FORMAT`, `OFFICIAL_PUBLISHER`, `connectionFieldSchema`, `capabilityDeclarationSchema`, `updateDeclarationSchema`, `manifestSchema`, `SynaplugManifest`, `ManifestRefusal`, `ManifestVerdict`, `rangeCovers`, `isNewerVersion`, `ManifestProduct`, `CompatibilityVerdict`, `judgeCompatibility`, `readManifest`, `publisherOf`. Also used on this page: `localizedTextSchema` and `SYNAPLUG_PROTOCOL_API` (`protocol.ts`), and `readUpdateDeclaration`, `feedSignatureUrl`, `judgeKeyContinuity`, `acceptThirdPartyUrl` from `@synaplug/protocol/feed`.
