[@synaplug/protocol](../../README.md) / [@synaplug/protocol](../README.md) / initializeResultSchema

# Variable: initializeResultSchema

> `const` **initializeResultSchema**: `ZodObject`\<\{ `extendedReasoningEffort`: `ZodOptional`\<`ZodBoolean`\>; `families`: `ZodArray`\<`ZodObject`\<\{ `family`: `ZodString`; `version`: `ZodNumber`; \}, `$strip`\>\>; `sandbox`: `ZodObject`\<\{ `permission`: `ZodBoolean`; \}, `$strip`\>; `sdkVersion`: `ZodString`; \}, `$strip`\>

The result of `initialize`: the families the connector serves and what it
observes about its sandbox. The connector does not report its own protocol
version here.
