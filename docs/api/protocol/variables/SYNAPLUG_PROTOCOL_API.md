[@synaplug/protocol](../../README.md) / [@synaplug/protocol](../README.md) / SYNAPLUG\_PROTOCOL\_API

# Variable: SYNAPLUG\_PROTOCOL\_API

> `const` **SYNAPLUG\_PROTOCOL\_API**: `"1.2.0"`

The protocol API version this code implements (semver): a manifest targets it
through its `protocol` range. The major follows `SYNAPLUG_PROTOCOL`; the minor
is bumped by every compatible addition.

A host tells the version it implements in `initialize.params.protocolVersion`
(absent: `1.0.0`); [judgeCompatibility](../functions/judgeCompatibility.md) uses this constant when the
host's [ManifestProduct](../interfaces/ManifestProduct.md) gives no `protocol` of its own.
