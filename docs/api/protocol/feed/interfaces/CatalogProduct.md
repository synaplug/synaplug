[@synaplug/protocol](../../../README.md) / [@synaplug/protocol/feed](../README.md) / CatalogProduct

# Interface: CatalogProduct

This host product: its short name, its connector API version, the families
it serves, and the protocol version (defaults to `SYNAPLUG_PROTOCOL_API`).

## Properties

### api

> **api**: `string`

The host's connector API version, matched against `products[id].api`.

***

### families

> **families**: `Readonly`\<`Record`\<`string`, `number`\>\>

The families the host serves, with their version; a version must match exactly.

***

### id

> **id**: `string`

Short name of the host product, matched against the keys of a version's `products`.

***

### protocol?

> `optional` **protocol?**: `string`

The protocol API version served; defaults to `SYNAPLUG_PROTOCOL_API` (`1.2.0`).
