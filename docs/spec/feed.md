# Update feeds

A Synaplug update feed is a signed JSON index of connector versions. The same
format serves two purposes: the catalog that a host reads to offer and update
connectors (`catalog.json`), and the feed that a third-party connector declares
in the `updates` field of its manifest to receive updates signed with its own
key. This page specifies the feed format, its detached signature, the rules
that decide whether a feed can be used, the update plan derived from it, the
rules that admit download addresses, and the third-party update regime. All of
it lives in the separate entry point `@synaplug/protocol/feed`.

Source: [`feed/catalog.ts`](../../packages/protocol/src/feed/catalog.ts),
[`feed/thirdPartyUpdates.ts`](../../packages/protocol/src/feed/thirdPartyUpdates.ts),
[`feed/index.ts`](../../packages/protocol/src/feed/index.ts),
[`manifest.ts`](../../packages/protocol/src/manifest.ts) (`updateDeclarationSchema`,
`judgeCompatibility`, `rangeCovers`, `isNewerVersion`, `OFFICIAL_PUBLISHER`, `publisherOf`),
[`protocol.ts`](../../packages/protocol/src/protocol.ts) (`localizedTextSchema`).
Generated JSON Schema: [`schemas/catalog-v1.schema.json`](../../packages/protocol/schemas/catalog-v1.schema.json).

## 1. Scope and terminology

The protocol code names the host side "core" and the connector side "plugin".
In this module that vocabulary survives only in identifiers (`PluginCatalog`,
`catalogPluginSchema`, `pluginId`, the `plugins` array). The prose below says
"host" and "connector".

`@synaplug/protocol/feed` re-exports `feed/catalog.ts` and
`feed/thirdPartyUpdates.ts`. The main entry point `@synaplug/protocol` does not
export these symbols; it does export `updateDeclarationSchema`,
`OFFICIAL_PUBLISHER`, `publisherOf`, `isNewerVersion`, `rangeCovers` and
`judgeCompatibility`, which this page also relies on (see the
[manifest](manifest.md) page).

The module is pure: it depends only on `zod` and its sibling files. It does not
download anything, does not verify signatures, and does not read a clock. Time
(`now`, in milliseconds since the Unix epoch) and the last accepted serial
number (`lastSerialSeen`) are inputs of every decision.

A host that reads a feed goes through these steps. Steps 1 to 3 are the host's
job; the module covers steps 4 to 6.

1. Admit the feed address (section 6).
2. Download the feed and its signature. A `catalog.json` is read as a stream
   and cut off beyond `CATALOG_MAX_BYTES`.
3. Verify the detached Ed25519 signature over the exact bytes downloaded, then
   decode them with `JSON.parse` (section 3).
4. Read the document with `readCatalog` (sections 4 and 5.1).
5. Judge it with `judgeCatalog`: serial number and expiry (section 5.2).
6. Compute offers (`installableOffers`, section 5.3) or an update plan
   (`planUpdates`, section 5.4; `planThirdPartyUpdate`, section 7.5).

There are two regimes:

| Regime      | Feed address                  | Signature address                                  | Signing key                                                       | Connectors listed                 |
| ----------- | ----------------------------- | -------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------- |
| Catalog     | supplied by the host          | `catalog.json.sig` (`CATALOG_SIGNATURE_FILE_NAME`) | an Ed25519 key dedicated to connectors                            | any number (0 to 500)             |
| Third party | `updates.url` of the manifest | `<updates.url>.sig` (`feedSignatureUrl`)           | `updates.publicKey` of the manifest, pinned at first installation | exactly one: the connector itself |

## 2. Constants

| Name                          | Value                | Enforced by                                                                                                                 |
| ----------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `CATALOG_FILE_NAME`           | `"catalog.json"`     | Not enforced; file name of the catalog.                                                                                     |
| `CATALOG_SIGNATURE_FILE_NAME` | `"catalog.json.sig"` | Not enforced; file name of the catalog's detached signature.                                                                |
| `CATALOG_FORMAT`              | `1`                  | `catalogSchema`: `format` must equal it.                                                                                    |
| `CATALOG_MAX_BYTES`           | `1048576` (1 MiB)    | Not enforced by the module (it never sees bytes); maximum size of a `catalog.json`, read as a stream and cut off beyond it. |
| `CATALOG_VALIDITY_DAYS`       | `90`                 | Not enforced; validity period, in days, of a published catalog.                                                             |
| `CATALOG_PACKAGE_MAX_BYTES`   | `62914560` (60 MiB)  | `catalogVersionSchema`: maximum of `size`.                                                                                  |

> **Unspecified.** `CATALOG_MAX_BYTES` is defined for `catalog.json`. The code
> does not say whether the same limit applies to a third-party feed, nor what
> size limit applies to a `.sig` file.

> **Known limitation.** `CATALOG_VALIDITY_DAYS` is not checked by `readCatalog`
> or `judgeCatalog`. A catalog whose `expiresAt` is any time after
> `publishedAt` is accepted, for example 400 days later. Only `expiresAt` is
> judged against `now`.

## 3. Signature

What the code fixes:

- The signature is a detached Ed25519 signature. It is computed over, and
  verified against, the exact bytes of the feed file, before any parsing.
  `readCatalog` only reads a document that has already been verified and
  decoded.
- The catalog file is named `catalog.json` (`CATALOG_FILE_NAME`) and its
  signature file `catalog.json.sig` (`CATALOG_SIGNATURE_FILE_NAME`).
- A third-party feed's signature is at the feed URL followed by `.sig`
  (`feedSignatureUrl`). It is verified with the `publicKey` of the connector's
  `updates` declaration (section 7).
- A third-party public key is the raw 32-byte Ed25519 public key, in standard
  base64 with padding: 44 characters, the last one `=`. The pattern
  `^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]=$` only admits the canonical encoding
  of exactly 32 bytes, so two equal keys always have the same text.

What the code does not fix:

> **Unspecified.** The encoding of the `.sig` file (raw 64 bytes, base64 or
> another text form) is not defined. Neither is the way a host obtains the
> catalog's address and public key ("supplied by the host"), the rotation of
> that key, or the HTTP details of the download (redirects, caching, content
> type, retries).

## 4. Feed format

A feed is a JSON object read by `catalogSchema`. Every object in it is strict:
a reader MUST refuse a document that contains an unknown field, at any level. A
new shape is introduced by incrementing `format`; a reader refuses a `format`
it does not know and applies nothing from it. No field has a default value.

The JSON Schema in `schemas/catalog-v1.schema.json` is generated from the zod
schemas. It does not carry the refinements listed under "Cross-field rules"
below, the instant check, or the URL check; the zod schemas remain the
reference.

### 4.1 Top level (`catalogSchema`, type `PluginCatalog`)

| Field         | Type                                     | Required | Constraints                                                   |
| ------------- | ---------------------------------------- | -------- | ------------------------------------------------------------- |
| `format`      | number                                   | yes      | Literal `1` (`CATALOG_FORMAT`).                               |
| `serial`      | integer                                  | yes      | `1` to `9007199254740991` (`Number.MAX_SAFE_INTEGER`).        |
| `publishedAt` | string                                   | yes      | UTC instant (section 4.4).                                    |
| `expiresAt`   | string                                   | yes      | UTC instant (section 4.4), strictly later than `publishedAt`. |
| `plugins`     | array of connector entries (section 4.2) | yes      | 0 to 500 items.                                               |

Cross-field rules:

- `expiresAt` MUST be strictly later than `publishedAt` (issue on `expiresAt`:
  `expiresAt must be later than publishedAt`).
- Connector `id` values MUST be unique within `plugins` (issue `duplicate id`).
- Within one connector, `version` strings MUST be unique (issue
  `duplicate version`). Uniqueness is on the exact string.

### 4.2 Connector entry (`catalogPluginSchema`, type `CatalogPlugin`)

| Field            | Type                                   | Required | Constraints                                                                  |
| ---------------- | -------------------------------------- | -------- | ---------------------------------------------------------------------------- |
| `id`             | string                                 | yes      | `^[a-z0-9][a-z0-9-]{0,31}\.[a-z0-9][a-z0-9-]{0,47}$` (`<publisher>.<name>`). |
| `name`           | localized text                         | yes      | See below.                                                                   |
| `description`    | localized text                         | no       | See below.                                                                   |
| `publisher`      | object                                 | yes      | Strict object, fields below.                                                 |
| `publisher.id`   | string                                 | yes      | `^[a-z0-9][a-z0-9-]{0,31}$`.                                                 |
| `publisher.name` | string                                 | yes      | 1 to 128 characters.                                                         |
| `versions`       | array of version entries (section 4.3) | yes      | 1 to 200 items.                                                              |

Localized text (`localizedTextSchema`) is an object whose keys are strings of 2
to 8 characters and whose values are strings of at most 512 characters.

> **Known limitation.** Localized text has no minimum number of entries: `{}`
> is a valid `name`. Keys are not checked as language tags. The schema does not
> require `publisher.id` to equal the part of `id` before the dot.

### 4.3 Version entry (`catalogVersionSchema`, type `CatalogVersion`)

| Field                | Type    | Required | Constraints                                                                                                               |
| -------------------- | ------- | -------- | ------------------------------------------------------------------------------------------------------------------------- |
| `version`            | string  | yes      | `^\d{1,6}\.\d{1,6}\.\d{1,6}(?:-[0-9A-Za-z.-]{1,64})?$` (section 4.5).                                                     |
| `protocol`           | string  | no       | Range `^(\^\|~\|>=)?\d{1,6}\.\d{1,6}\.\d{1,6}$` over the protocol API (protocol 1.1).                                     |
| `products`           | object  | no       | Keys `^[a-z][a-z0-9-]{0,31}$` (host product ids); each value is a strict object `{ "api": <range> }`, same range pattern. |
| `families`           | array   | yes      | 1 to 16 items, each a strict object below.                                                                                |
| `families[].family`  | string  | yes      | `^[a-z][a-z0-9]*(?:\.[a-z][a-zA-Z0-9]*)+$`, at most 64 characters.                                                        |
| `families[].version` | integer | yes      | `1` or more (at most `9007199254740991` in the JSON Schema).                                                              |
| `size`               | integer | yes      | `1` to `62914560` (`CATALOG_PACKAGE_MAX_BYTES`).                                                                          |
| `sha256`             | string  | yes      | `^[0-9a-f]{64}$` (lowercase hexadecimal).                                                                                 |
| `url`                | string  | yes      | At most 1,024 characters; `catalogUrlKind(url)` is not `null` (section 6.1).                                              |
| `withdrawn`          | boolean | yes      | `true` marks a withdrawn version.                                                                                         |

`protocol` and `products` follow the manifest rule (`judgeCompatibility`, see
the [manifest](manifest.md) page): `protocol`, when present, alone decides
against the protocol API version the host serves; a host listed in `products`
narrows it with its own API range; with neither `protocol` nor an entry for the
host, the version does not serve that host.

> **Known limitation.** The schema accepts a version entry with neither
> `protocol` nor `products`. Such an entry is valid but never serves any host
> (`servesProduct` returns `false`).

> **Unspecified.** The code does not say which bytes `sha256` and `size`
> describe, and the module never checks a downloaded package against them. It
> does not require the manifest inside the package to carry the same `id` and
> `version` as the entry.

### 4.4 Instants (`isoInstantMs`)

`publishedAt` and `expiresAt` are read without a clock by
`isoInstantMs(text): number | null`, which returns milliseconds since the epoch,
or `null` when the text is refused. An accepted instant:

- matches `YYYY-MM-DDTHH:MM:SSZ` or `YYYY-MM-DDTHH:MM:SS.fZ` with 1 to 3
  fractional digits; `T` and `Z` are uppercase; no offset other than `Z`;
- has a four-digit year, a month from 1 to 12, a day that exists in that month
  of the Gregorian calendar (29 February only in leap years), an hour from 0 to
  23, minutes and seconds from 0 to 59 (no leap second).

For accepted instants the result equals `Date.parse(text)`. The output of
`Date.prototype.toISOString()` for years 0000 to 9999 is accepted.

### 4.5 Versions and ranges

A version is `MAJOR.MINOR.PATCH`, each part 1 to 6 digits, optionally followed
by `-` and a prerelease of 1 to 64 characters from `[0-9A-Za-z.-]`. Build
metadata (`+...`) is not accepted.

A range is `x.y.z` (exactly that version), `>=x.y.z`, `~x.y.z` (same major and
minor, not lower) or `^x.y.z` (same major if it is not 0; else same minor if it
is not 0; else exactly `0.0.z`), as decided by `rangeCovers`.

Versions are ordered by `isNewerVersion(a, b)`: `a` is newer than `b` when its
numeric `MAJOR.MINOR.PATCH` is greater. The prerelease part is ignored.

> **Known limitation.** Because the prerelease part is ignored, `1.0.0-beta`
> and `1.0.0` compare as equal, and leading zeros are accepted (`01.0.0` is a
> valid version). See section 5.4 for the effect on ordering and updates.

## 5. Reading, judging and planning

### 5.1 `readCatalog`

```ts
type CatalogReading = { ok: true; catalog: PluginCatalog } | { ok: false; issues: string[] };
function readCatalog(raw: unknown): CatalogReading;
```

`readCatalog` takes a value that has already been verified (signature) and
decoded (`JSON.parse`), and checks it against `catalogSchema`. On failure it
returns at most 20 issues, each formatted as `<path>: <message>`, where `<path>`
is the dotted path of the offending value (for example
`plugins.0.versions.1.version`) or `(root)`.

> **Unspecified.** The text of the issue messages comes from the schema
> library and is not part of the format.

### 5.2 `judgeCatalog`

```ts
type CatalogRefusal = 'serial_rollback' | 'expired';
function judgeCatalog(
  catalog: PluginCatalog,
  input: { now: number; lastSerialSeen: number },
): { ok: true } | { ok: false; reason: CatalogRefusal };
```

The checks run in this order:

1. `serial_rollback` when `catalog.serial < lastSerialSeen`. A serial equal to
   `lastSerialSeen` is accepted: it is the same catalog read again. This
   protects against a rollback to an older signed catalog.
2. `expired` when `now >= expiresAt`. This protects against a freeze: a
   catalog held back by a third party stops being used once it expires.

`publishedAt` is not compared with `now`: a catalog whose `publishedAt` is in
the future is accepted.

> **Unspecified.** The code does not say where `lastSerialSeen` is stored, its
> initial value (the tests use `0`), or when it is updated. `planUpdates`
> returns the catalog's `serial` with an accepted plan, but the code does not
> state that the host records it. It does not check that two documents with the
> same serial are identical. For a third-party feed, it does not say whether
> the serial is kept per connector or per feed URL, nor what happens to it when
> the declared URL changes (section 7.4).

### 5.3 Compatibility with the host: `servesProduct` and `installableOffers`

The host describes itself with a `CatalogProduct`:

| Field      | Type                               | Required | Meaning                                                                         |
| ---------- | ---------------------------------- | -------- | ------------------------------------------------------------------------------- |
| `id`       | string                             | yes      | Short name of the host product, matched against keys of `products`.             |
| `api`      | string                             | yes      | The host's connector API version, matched against `products[id].api`.           |
| `families` | `Readonly<Record<string, number>>` | yes      | The families the host serves, with their version.                               |
| `protocol` | string                             | no       | The protocol API version served; defaults to `SYNAPLUG_PROTOCOL_API` (`1.2.0`). |

`servesProduct(entry, product): boolean` is `true` when:

1. `judgeCompatibility(entry, product)` accepts the entry: the `protocol`
   range, if present, covers `product.protocol`; then the range listed for
   `product.id` in `products`, if present, covers `product.api`; and at least
   one of the two is present; and
2. at least one item of `entry.families` has `product.families[family] === version`
   (exact family version).

`installableOffers(catalog, product, { allowLoopback }): CatalogOffer[]`
returns, for each connector of the catalog in catalog order, the versions that
are not withdrawn, that serve the product, and whose `url` passes
`acceptUrl(url, { allowLoopback })` (section 6.2). The versions are sorted
newest first. A connector without any such version is left out.

| `CatalogOffer` field | Type                           | Content                                                        |
| -------------------- | ------------------------------ | -------------------------------------------------------------- |
| `pluginId`           | string                         | The connector `id`.                                            |
| `name`               | `Record<string, string>`       | The connector `name`.                                          |
| `description`        | `Record<string, string>`       | Present only when the connector has a `description`.           |
| `publisher`          | `{ id: string; name: string }` | The connector `publisher`.                                     |
| `versions`           | `CatalogVersion[]`             | Installable versions, newest first; never a withdrawn version. |

`isWithdrawnInCatalog(catalog, pluginId, version): boolean` is `true` when the
catalog lists that exact version of that connector with `withdrawn: true`. It
serves a host that installs a package signed by the catalog's publisher, and
checks it against the last valid catalog. A connector or version the catalog
does not list is not withdrawn.

### 5.4 `planUpdates`

```ts
interface InstalledForUpdate {
  pluginId: string;
  version: string; // the version currently served
  previousVersion: string | null; // the previous version kept on disk, or null
}
interface PlanInput {
  catalog: PluginCatalog;
  product: CatalogProduct;
  installed: readonly InstalledForUpdate[];
  now: number;
  lastSerialSeen: number;
  allowLoopback: boolean;
}
type UpdatePlan =
  | { kind: 'refused'; reason: CatalogRefusal }
  | { kind: 'ok'; serial: number; actions: UpdateAction[] };
function planUpdates(input: PlanInput): UpdatePlan;
```

`planUpdates` first calls `judgeCatalog`. A refused catalog decides nothing:
the result is `{ kind: 'refused', reason }` and carries no action. Otherwise the
result is `{ kind: 'ok', serial: catalog.serial, actions }`, with at most one
action per installed connector, in the order of `installed`.

For each installed connector:

- If the catalog does not list its `pluginId`, it is left untouched (no action).
- The installed version is withdrawn when the catalog lists that exact version
  string with `withdrawn: true`. A version the catalog does not list is not
  withdrawn.
- The best update is the first version, in the newest-first order of
  `installableOffers`, that is strictly newer than the installed version
  (`isNewerVersion`). It is therefore not withdrawn, it serves the product, and
  its URL passes `acceptUrl`.
- When the installed version is withdrawn, a fallback is computed. The previous
  version is safe when `previousVersion` is not `null`, differs from the
  installed version, and is not marked withdrawn in the catalog. The fallback
  is `{ kind: 'rollback', to: previousVersion }` when it is safe, and
  `{ kind: 'disable' }` otherwise.

| Installed version withdrawn | Best update exists | Previous version safe | Action                                        |
| --------------------------- | ------------------ | --------------------- | --------------------------------------------- |
| no                          | yes                | (not used)            | `update`, `ifFails: null`                     |
| no                          | no                 | (not used)            | none                                          |
| yes                         | yes                | yes                   | `update`, `ifFails: { kind: 'rollback', to }` |
| yes                         | yes                | no                    | `update`, `ifFails: { kind: 'disable' }`      |
| yes                         | no                 | yes                   | `rollback`                                    |
| yes                         | no                 | no                    | `disable`                                     |

The actions (`UpdateAction`):

| `kind`     | Fields                                                                                         | Meaning                                                                                                                                    |
| ---------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `update`   | `pluginId: string`, `from: string`, `to: CatalogVersion`, `ifFails: WithdrawnFallback \| null` | Install `to`. `ifFails` is non-null only when the installed version is withdrawn: it is what remains to be done if the installation fails. |
| `rollback` | `pluginId: string`, `withdrawn: string`, `to: string`                                          | The installed version (`withdrawn`) is withdrawn: go back to the previous version kept on disk (`to`).                                     |
| `disable`  | `pluginId: string`, `withdrawn: string`                                                        | The installed version is withdrawn and no safe previous version exists: disable the connector.                                             |

`WithdrawnFallback` is `{ kind: 'rollback'; to: string } | { kind: 'disable' }`.

> **Known limitation.** A previous version that the catalog does not list
> counts as safe, and the previous version is never checked against the
> product (`servesProduct`) or against `acceptUrl`: a rollback can target a
> version that the catalog would not offer.

> **Known limitation.** The newest-first order breaks ties between versions
> with the same `MAJOR.MINOR.PATCH` by descending string comparison, so a
> prerelease sorts before its release (`1.0.1-rc.1`, `1.0.0-beta`, `1.0.0`,
> `0.9.0`). Consequences: with `1.0.1` and `1.0.1-beta` both installable and
> `1.0.0` installed, the plan proposes `1.0.1-beta`; a prerelease is proposed
> as an update to an older release; an installed `1.0.0-beta` is never updated
> to `1.0.0`.

> **Unspecified.** The code does not define how a host carries out the
> actions: verifying the downloaded package against `size` and `sha256`, what
> "disable" means for a connector, how many previous versions are kept on disk,
> or how often a plan is computed.

## 6. Address admission

### 6.1 URL forms: `catalogUrlKind`

`catalogUrlKind(url): 'https' | 'loopback' | null` classifies a URL. The `url`
of every version entry MUST be of kind `https` or `loopback`; the schema checks
this whatever the host's options, and the host's options are applied later.

A URL is refused (`null`) when it contains `/../` or `/./`, or ends with `/..`.
Otherwise:

- `https`: `https://`, then a host name of at least two dot-separated labels,
  each made of lowercase letters, digits and inner hyphens, 1 to 64 characters,
  starting and ending with a letter or digit; then an optional `:` and 1 to 5
  digits; then a path that starts with `/`, made of non-empty segments of
  `[A-Za-z0-9._~%+-]` (the last segment may be empty).
- `loopback`: `http://`, then `127.0.0.1`, `localhost` or `[::1]`, then a
  mandatory `:` and 1 to 5 digits, then a path of the same form.

As a consequence, a URL is refused when it has a query, a fragment, user
information (`user:pw@`), uppercase letters in the host name, a single-label
host (`https://localhost/x`), a trailing dot in the host name, a bracketed IPv6
host for `https`, an empty segment (`//`), no path at all
(`https://example.org`), or another scheme. Internationalized host names must
be written in their ASCII (`xn--`) form.

> **Known limitation.** The port is not range-checked (`:99999` is accepted).
> A host name label may have 64 characters, one more than DNS allows, and the
> host name as a whole has no length limit other than the 1,024 characters of
> `url`.
> A trailing `/.` is accepted, and percent-encoded dot segments such as
> `/%2e%2e/` are accepted. A host made only of digit labels, such as
> `10.0.0.1`, is of kind `https`.

### 6.2 Catalog URLs: `acceptUrl`

`acceptUrl(url, { allowLoopback }): boolean` accepts a URL of kind `https`, and
a URL of kind `loopback` only when `allowLoopback` is `true`. Loopback is meant
for test setups only. `installableOffers` and `planUpdates` apply this rule to
every version they offer.

`acceptUrl` does not look at the address the host name designates: for the
catalog, `https://10.0.0.1/catalog.json` is accepted. Third-party URLs follow a
stricter rule.

### 6.3 Third-party URLs: `acceptThirdPartyUrl`

`acceptThirdPartyUrl(url, { allowLoopback }): boolean` applies to every
third-party URL: the feed, its signature and the packages it lists.

- A URL of kind `loopback` is accepted only when `allowLoopback` is `true`.
- A URL of kind `https` is accepted when its host name (without the port) is
  not refused by `isForbiddenThirdPartyHost`.
- Anything else is refused.

`isForbiddenThirdPartyHost(host): boolean` lowercases the host name and removes
one trailing dot, then refuses:

- `localhost` and any name ending in `.localhost`;
- any literal IPv6 address (a name that starts with `[` or contains `:`), even
  a public one;
- a canonical dotted IPv4 address (four decimal octets 0 to 255, without
  leading zeros) that is private or special (table below); a public one, such
  as `93.184.216.34`, is allowed;
- any other name whose last label is all digits, or `0x` followed by zero or
  more hexadecimal digits (so `example.0x` is refused too). A URL parser could
  read such a name as an IPv4 address: `0177.0.0.1`, `10.1`, `127.1`,
  `0x7f.1`, `example.123`.

The host name is checked without DNS. Resolving it is left to the host: the
package documentation states that, before each request, the host's network
layer refuses a host name any of whose resolved addresses is private or
special, and `isPrivateOrSpecialAddress` is exported for that purpose. The
package does not perform this check.

> **Unspecified.** The code does not define how a host follows HTTP redirects
> for third-party URLs, whether each redirect target goes through the same
> admission, or how it ensures that the connection goes to the address that was
> checked.

### 6.4 `isPrivateOrSpecialAddress`

`isPrivateOrSpecialAddress(address): boolean` takes a literal IP address, a
dotted IPv4 address or an IPv6 address with or without brackets, with an
optional zone (`%en0`, ignored). A string that is neither a canonical dotted
IPv4 address nor contains `:` returns `false` (for example `example.org`, or
`10.1`). An IPv6 form that cannot be parsed (for example `1::2::3`) returns
`true`.

IPv4 addresses refused:

| Block                               | Purpose                              |
| ----------------------------------- | ------------------------------------ |
| `0.0.0.0/8`                         | "this network", including `0.0.0.0`  |
| `10.0.0.0/8`                        | private                              |
| `100.64.0.0/10`                     | carrier-grade NAT                    |
| `127.0.0.0/8`                       | loopback                             |
| `169.254.0.0/16`                    | link-local, cloud metadata endpoints |
| `172.16.0.0/12`                     | private                              |
| `192.0.0.0/24`, `192.0.2.0/24`      | protocol assignments, documentation  |
| `192.168.0.0/16`                    | private                              |
| `198.18.0.0/15`                     | benchmarking                         |
| `198.51.100.0/24`, `203.0.113.0/24` | documentation                        |
| `224.0.0.0` and above               | multicast, reserved, broadcast       |

IPv6 addresses refused:

| Form                             | Rule                                                                               |
| -------------------------------- | ---------------------------------------------------------------------------------- |
| `::`, `::1`                      | unspecified, loopback                                                              |
| `::ffff:a.b.c.d` and `::a.b.c.d` | IPv4-mapped and IPv4-compatible: refused when the embedded IPv4 address is refused |
| `64:ff9b::/32`                   | NAT64: refused when the IPv4 address in the last 32 bits is refused                |
| `fc00::/7`                       | unique local                                                                       |
| `fe80::/10`                      | link-local                                                                         |
| `ff00::/8`                       | multicast                                                                          |
| `2001:db8::/32`                  | documentation                                                                      |

The embedded IPv4 address may be written in dotted form or as two hexadecimal
groups (`::ffff:7f00:1`).

> **Known limitation.** These lists are exhaustive for the reference
> implementation. Other special-purpose blocks are not refused, for example
> `192.88.99.0/24`, `2002::/16` (6to4), `2001::/32` (Teredo), `fec0::/10`,
> `100::/64` and `::ffff:0:0:0/96`, whatever IPv4 address they embed.

## 7. Third-party updates

A third-party connector can receive updates from a feed signed with its own
key, without going through a catalog.

### 7.1 The manifest `updates` declaration (`updateDeclarationSchema`, type `UpdateDeclaration`)

`updates` is an optional field of a `synaplug/1` manifest, with no default. It
is a strict object:

| Field       | Type   | Required | Constraints                                                                                             |
| ----------- | ------ | -------- | ------------------------------------------------------------------------------------------------------- |
| `url`       | string | yes      | 1 to 1,024 characters. Admitted separately by `acceptThirdPartyUrl`.                                    |
| `publicKey` | string | yes      | `^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]=$`: raw 32-byte Ed25519 public key, standard base64 with padding. |

```json
{
  "updates": {
    "url": "https://updates.example.org/acme.llm/feed.json",
    "publicKey": "qT6+hG7tFHlMstS8agEI5fGLp2EPy9R3O0ZlSJAL+ws="
  }
}
```

`url` designates a feed in the format of section 4 (same schema, same serial
and expiry rules) that lists only this connector. Its signature is at
`<url>.sig` and is verified with `publicKey`.

### 7.2 `readUpdateDeclaration`

```ts
type DeclarationReading =
  | { kind: 'none' }
  | { kind: 'declared'; declaration: UpdateDeclaration }
  | { kind: 'invalid'; reason: 'shape' | 'url' | 'official_publisher' };
function readUpdateDeclaration(
  manifest: unknown,
  options: { allowLoopback: boolean },
): DeclarationReading;
```

`readUpdateDeclaration` reads the field from a raw manifest or from one that has
already been read. It does not validate the rest of the manifest. In order:

1. `none` when the manifest is not a plain object or has no own `updates`
   property: no network updates.
2. `invalid` / `official_publisher` when `id` is a string containing a dot
   whose publisher (`publisherOf`, the part before the first dot) is
   `OFFICIAL_PUBLISHER` (`"synaplug"`). This check comes before the shape check.
3. `invalid` / `shape` when `updates` does not match `updateDeclarationSchema`
   (unknown field, missing field, malformed or non-canonical key, key of
   another length).
4. `invalid` / `url` when `acceptThirdPartyUrl(url, options)` refuses the URL
   (for example `http://example.org/feed.json` or
   `https://192.168.1.5/feed.json`).
5. `declared` otherwise.

> **Unspecified.** The code does not say what a host does with an `invalid`
> reading: refuse the package, or install it without network updates.

### 7.3 Reserved publisher

`OFFICIAL_PUBLISHER` is `"synaplug"`: the publisher id reserved for connectors
signed with the official key. A connector of that publisher declares no
`updates`; it follows the catalog. `readUpdateDeclaration` reports such a
declaration as `invalid` with reason `official_publisher`.

> **Known limitation.** `manifestSchema` and `readManifest` accept an `updates`
> field on a manifest of the reserved publisher; only `readUpdateDeclaration`
> reports it. `planThirdPartyUpdate` does not check the publisher itself: it
> relies on the declaration having been read first.

> **Unspecified.** The code does not say who holds the official key, whether
> the reserved publisher id can be configured by a host, or whether a catalog
> may list connectors of other publishers (the schema allows any `publisher.id`).

### 7.4 Key continuity: `judgeKeyContinuity`

The key is pinned at first installation: it is the `publicKey` of the installed
manifest's declaration. When an update package arrives,
`judgeKeyContinuity(pinned, nextManifest, options)` reads the new manifest's
declaration with `readUpdateDeclaration` and decides:

```ts
type KeyContinuity =
  | { ok: true; next: UpdateDeclaration | null }
  | { ok: false; reason: 'key_changed' | 'declaration_invalid' };
```

| New manifest's declaration        | Result                                                                |
| --------------------------------- | --------------------------------------------------------------------- |
| `none`                            | `{ ok: true, next: null }`: accepted, further updates stop.           |
| `invalid` (any reason)            | `{ ok: false, reason: 'declaration_invalid' }`                        |
| `declared`, different `publicKey` | `{ ok: false, reason: 'key_changed' }`                                |
| `declared`, same `publicKey`      | `{ ok: true, next: <declaration> }`: accepted, even if `url` changed. |

Keys are compared as strings; the canonical base64 pattern makes this the same
as comparing the 32 bytes. Only a reinstallation changes the pinned key.

> **Unspecified.** The code does not define what counts as a reinstallation,
> nor state that the host replaces its stored URL with `next.url`.

### 7.5 Feed scope and plan: `planThirdPartyUpdate`

```ts
type FeedScopeRefusal = 'feed_scope';
function planThirdPartyUpdate(input: {
  feed: PluginCatalog;
  installed: InstalledForUpdate;
  product: CatalogProduct;
  now: number;
  lastSerialSeen: number;
  allowLoopback: boolean;
}): UpdatePlan | { kind: 'refused'; reason: FeedScopeRefusal };
```

1. The feed MUST list exactly one connector, whose `id` equals
   `installed.pluginId`. Otherwise the result is
   `{ kind: 'refused', reason: 'feed_scope' }`: a third-party key never updates
   another connector. This check comes before the serial and expiry checks.
2. Versions whose `url` fails `acceptThirdPartyUrl` are removed, unless they
   are withdrawn. A version whose URL names a local host, or a private or
   special address written literally, is never offered; a host name that only
   resolves to such an address is left to the host's DNS check (section 6.3).
   A withdrawn version keeps its effect (going back to the previous version or
   disabling).
3. `planUpdates` then applies with the same inputs (section 5.4), including
   `judgeCatalog` and `acceptUrl`.

The feed's `name` and `publisher` are not compared with the installed manifest.

## 8. Examples

All examples below are checked against `catalogSchema` (zod) and
`schemas/catalog-v1.schema.json`. Hashes and sizes are illustrative.

### 8.1 Catalog

```json
{
  "format": 1,
  "serial": 42,
  "publishedAt": "2026-12-01T09:00:00Z",
  "expiresAt": "2027-03-01T09:00:00Z",
  "plugins": [
    {
      "id": "acme.chat",
      "name": { "en": "Acme Chat", "fr": "Acme Chat" },
      "description": { "en": "Chat models for the ai.chat family." },
      "publisher": { "id": "acme", "name": "Acme" },
      "versions": [
        {
          "version": "1.4.0",
          "protocol": "^1.0.0",
          "families": [{ "family": "ai.chat", "version": 1 }],
          "size": 182044,
          "sha256": "9248c9962ac290d8df2760709ee7e94cf29f2a03d205b1fdbadb21afb16c952e",
          "url": "https://downloads.example.org/acme.chat/1.4.0/acme.chat-1.4.0.synaplug",
          "withdrawn": false
        },
        {
          "version": "1.4.1",
          "protocol": "^1.1.0",
          "families": [{ "family": "ai.chat", "version": 1 }],
          "size": 182310,
          "sha256": "60c9965d6594050ec2b67adc69a22ce6be1102ed4752e4e75ffc413b4a2aeffd",
          "url": "https://downloads.example.org/acme.chat/1.4.1/acme.chat-1.4.1.synaplug",
          "withdrawn": true
        },
        {
          "version": "1.5.0",
          "protocol": "^1.1.0",
          "products": { "test-host": { "api": "^1.0.0" } },
          "families": [{ "family": "ai.chat", "version": 1 }],
          "size": 190876,
          "sha256": "8f9112f53ba6068c8b082f669e0fc21ce407b82d1c4a57b08de2805f6abafa97",
          "url": "https://downloads.example.org/acme.chat/1.5.0/acme.chat-1.5.0.synaplug",
          "withdrawn": false
        }
      ]
    },
    {
      "id": "acme.render",
      "name": { "en": "Acme Render" },
      "publisher": { "id": "acme", "name": "Acme" },
      "versions": [
        {
          "version": "2.0.0",
          "products": { "test-host": { "api": "^1.0.0" } },
          "families": [{ "family": "design.mockup", "version": 1 }],
          "size": 74512,
          "sha256": "c5605e57e307ceea1988ee171ff6f8c8842320c44089d19286140e48b0c9a45d",
          "url": "https://downloads.example.org/acme.render/2.0.0/acme.render-2.0.0.synaplug",
          "withdrawn": false
        }
      ]
    }
  ]
}
```

For the host
`{ "id": "test-host", "api": "1.0.0", "families": { "ai.chat": 1, "design.mockup": 1 }, "protocol": "1.1.0" }`,
at `now` = `2026-12-08T00:00:00Z` with `lastSerialSeen` = 41:

- `judgeCatalog` returns `{ "ok": true }`.
- `installableOffers` offers `acme.chat` with versions `1.5.0`, `1.4.0` (1.4.1
  is withdrawn) and `acme.render` with `2.0.0`.
- With `acme.chat` 1.4.1 installed (previous version 1.4.0 on disk),
  `acme.render` 2.0.0 installed, and `acme.search` 0.3.0 installed (not in the
  catalog), `planUpdates` returns:

```json
{
  "kind": "ok",
  "serial": 42,
  "actions": [
    {
      "kind": "update",
      "pluginId": "acme.chat",
      "from": "1.4.1",
      "to": {
        "version": "1.5.0",
        "protocol": "^1.1.0",
        "products": { "test-host": { "api": "^1.0.0" } },
        "families": [{ "family": "ai.chat", "version": 1 }],
        "size": 190876,
        "sha256": "8f9112f53ba6068c8b082f669e0fc21ce407b82d1c4a57b08de2805f6abafa97",
        "url": "https://downloads.example.org/acme.chat/1.5.0/acme.chat-1.5.0.synaplug",
        "withdrawn": false
      },
      "ifFails": { "kind": "rollback", "to": "1.4.0" }
    }
  ]
}
```

### 8.2 Third-party feed

The connector `acme.llm` declares the `updates` field shown in section 7.1. Its
feed is at `https://updates.example.org/acme.llm/feed.json`, and its signature
at `https://updates.example.org/acme.llm/feed.json.sig`:

```json
{
  "format": 1,
  "serial": 7,
  "publishedAt": "2026-12-02T10:30:00Z",
  "expiresAt": "2027-01-31T10:30:00Z",
  "plugins": [
    {
      "id": "acme.llm",
      "name": { "en": "Acme LLM" },
      "publisher": { "id": "acme", "name": "Acme" },
      "versions": [
        {
          "version": "1.0.1",
          "protocol": "^1.1.0",
          "families": [{ "family": "ai.chat", "version": 1 }],
          "size": 96210,
          "sha256": "d977143676c476ef9eeb157138edb88a35379025c62b77421e82bbacc690df24",
          "url": "https://updates.example.org/acme.llm/acme.llm-1.0.1.synaplug",
          "withdrawn": false
        }
      ]
    }
  ]
}
```

With `acme.llm` 1.0.0 installed and `lastSerialSeen` = 6, for the same host
and `now` as above, `planThirdPartyUpdate` returns an `ok` plan with serial 7
and one `update` action to 1.0.1 with `ifFails: null`. The same feed given for
another installed connector returns `{ "kind": "refused", "reason": "feed_scope" }`.

## 9. Exported symbols

From `@synaplug/protocol/feed`:

| Symbol                                                                                                                                          | Kind             | Section  |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | -------- |
| `CATALOG_FILE_NAME`, `CATALOG_SIGNATURE_FILE_NAME`, `CATALOG_FORMAT`, `CATALOG_MAX_BYTES`, `CATALOG_VALIDITY_DAYS`, `CATALOG_PACKAGE_MAX_BYTES` | constants        | 2        |
| `catalogSchema`, `catalogPluginSchema`, `catalogVersionSchema`                                                                                  | zod schemas      | 4        |
| `PluginCatalog`, `CatalogPlugin`, `CatalogVersion`                                                                                              | types            | 4        |
| `isoInstantMs`                                                                                                                                  | function         | 4.4      |
| `readCatalog`, `CatalogReading`                                                                                                                 | function, type   | 5.1      |
| `judgeCatalog`, `CatalogRefusal`                                                                                                                | function, type   | 5.2      |
| `CatalogProduct`, `servesProduct`, `installableOffers`, `CatalogOffer`, `isWithdrawnInCatalog`                                                  | types, functions | 5.3      |
| `planUpdates`, `PlanInput`, `InstalledForUpdate`, `UpdatePlan`, `UpdateAction`, `WithdrawnFallback`                                             | function, types  | 5.4      |
| `catalogUrlKind`, `acceptUrl`                                                                                                                   | functions        | 6.1, 6.2 |
| `acceptThirdPartyUrl`, `isForbiddenThirdPartyHost`, `isPrivateOrSpecialAddress`                                                                 | functions        | 6.3, 6.4 |
| `UpdateDeclaration`, `readUpdateDeclaration`, `DeclarationReading`                                                                              | type, function   | 7.1, 7.2 |
| `feedSignatureUrl`                                                                                                                              | function         | 3, 7.1   |
| `judgeKeyContinuity`, `KeyContinuity`                                                                                                           | function, type   | 7.4      |
| `planThirdPartyUpdate`, `FeedScopeRefusal`                                                                                                      | function, type   | 7.5      |

From `@synaplug/protocol`, used here: `updateDeclarationSchema`,
`OFFICIAL_PUBLISHER`, `publisherOf`, `judgeCompatibility`, `rangeCovers`,
`isNewerVersion`, `SYNAPLUG_PROTOCOL_API`, `localizedTextSchema`.
