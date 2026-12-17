[@synaplug/protocol](../../README.md) / [@synaplug/protocol](../README.md) / ManifestProduct

# Interface: ManifestProduct

The host that checks a manifest or a catalog: it describes itself, the module knows none.

## Properties

### api

> **api**: `string`

The connector API version of this host (`x.y.z`).

***

### families

> **families**: `Readonly`\<`Record`\<`string`, `number`\>\>

The families the host serves, each at one version (family name to
version). A declared capability is kept only when its version is exactly
the one given here.

***

### id

> **id**: `string`

The host id, looked up in the `products` of a manifest. An id that does
not match `^[a-z][a-z0-9-]{0,31}$` can never be listed there.

***

### protocol?

> `optional` **protocol?**: `string`

The protocol API version served; defaults to `SYNAPLUG_PROTOCOL_API` (`'1.2.0'`).
