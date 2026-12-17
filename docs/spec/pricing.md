# Model pricing and cost estimation

Since protocol 1.1, a connector can declare the price of a text model, in US dollars per million tokens, and whether its calls have a per-call cost at all. A connector can also report the measured price of one call in `usage.priceUsd`. From these values, `estimateChatCost` gives a host the cost of an `ai.chat` call, before the call (from estimated token counts) or after it (from the returned `usage`), so that it can keep a budget. This page defines the declared fields, the measured price, every rule of the estimate, and the cases in which the cost is unknown.

Source: [`pricing.ts`](../../packages/protocol/src/pricing.ts), [`protocol.ts`](../../packages/protocol/src/protocol.ts) (`modelPricingSchema`, `COST_PER_CALL`, `modelCapabilitiesSchema`, `usageSchema`). JSON Schema: [`schemas/protocol-v1.2.schema.json`](../../packages/protocol/schemas/protocol-v1.2.schema.json), where the capabilities are inlined in the `$defs` `ai.listModels.result` (`models[].capabilities`), `ai.probeModel.result` (`capabilities`) and `ai.chat.params` (`capabilities.values`), and the usage in `ai.chat.result` (`usage`).

Related pages: [Overview](overview.md), [Models: listing, connection tests and probes](models.md), [The `ai.chat` family](ai-chat.md), [Image generation and editing](images.md).

The reference implementation is the `@synaplug/protocol` package. In the code, "core" names the host and "plugin" the connector; this page uses "host" and "connector".

## Where prices are declared

The price is part of a model's capabilities (`modelCapabilitiesSchema`, type `ModelCapabilities`), which travel in:

- the `ai.listModels` result, in `models[].capabilities`;
- the `ai.probeModel` result, in `capabilities`;
- the `ai.chat` params, in `capabilities.values` (the host's view of the called model).

Two optional fields carry the price:

| Field         | Type                          | Required | Constraints                                 |
| ------------- | ----------------------------- | -------- | ------------------------------------------- |
| `pricing`     | object (`modelPricingSchema`) | no       | See [Declared price](#declared-price).      |
| `costPerCall` | string                        | no       | One of `metered`, `none` (`COST_PER_CALL`). |

Both fields are protocol 1.1 additions. `modelCapabilitiesSchema` is not strict, so a protocol 1.0 peer, which does not know these fields, ignores them instead of refusing the message.

The origin of both values can be reported field by field: `pricing` and `costPerCall` belong to `SOURCED_CAPABILITY_FIELDS` but not to the frozen `SOURCED_CAPABILITY_FIELDS_V1`, so their origin (`declared`, `detected`, `manual` or `default`) travels in `extraSources`, not in `sources`.

## Declared price

`modelPricingSchema` (type `ModelPricing`), in US dollars per million tokens:

| Field                   | Type   | Required | Constraints  | Meaning                                                                  |
| ----------------------- | ------ | -------- | ------------ | ------------------------------------------------------------------------ |
| `inputPerMTokUsd`       | number | yes      | 0 to 100,000 | Price of an input token not read from or written to the cache.           |
| `outputPerMTokUsd`      | number | yes      | 0 to 100,000 | Price of an output token.                                                |
| `cachedInputPerMTokUsd` | number | no       | 0 to 100,000 | Price of an input token read from the cache. Absent: `inputPerMTokUsd`.  |
| `cacheWritePerMTokUsd`  | number | no       | 0 to 100,000 | Price of an input token written to the cache. Absent: `inputPerMTokUsd`. |

The object is not strict: an unknown field is accepted and dropped. The declared price is an estimate for the host's budget, never a contract: a measured price (`usage.priceUsd`) takes precedence.

## Per-call cost

`COST_PER_CALL` is `['metered', 'none']`:

| `costPerCall` | Meaning                                                                            |
| ------------- | ---------------------------------------------------------------------------------- |
| `metered`     | Every call is billed by usage.                                                     |
| `none`        | No per-call cost (for example, a local model).                                     |
| absent        | Unknown; the package documentation says it is treated as paid at an unknown price. |

Any other value makes the capabilities invalid (`costPerCall: 'free'` is refused).

## Measured price and token counts

The result of `ai.chat` carries an optional `usage` object (`usageSchema`). Absent is not zero: a connector that does not know the usage does not make it up.

| Field                      | Type    | Required | Constraints            |
| -------------------------- | ------- | -------- | ---------------------- |
| `inputTokens`              | integer | yes      | At least 0.            |
| `outputTokens`             | integer | yes      | At least 0.            |
| `cacheCreationInputTokens` | integer | no       | At least 0.            |
| `cacheReadInputTokens`     | integer | no       | At least 0.            |
| `reasoningTokens`          | integer | no       | At least 0.            |
| `inputExcludesCache`       | boolean | no       | Only the value `true`. |
| `priceUsd`                 | number  | no       | 0 to 1,000,000.        |

- By default, `inputTokens` counts every input token, cache reads and cache writes included. With `inputExcludesCache: true`, `inputTokens` counts only the input tokens that were neither read from nor written to the cache, and the cache tokens are counted only in their own fields.
- `priceUsd` is the price of the call, in US dollars, when the connector knows it. Absent is not zero.

## `estimateChatCost`

```ts
function estimateChatCost(
  capabilities: Pick<ModelCapabilities, 'pricing' | 'costPerCall'>,
  tokens: TokenCounts,
): CostEstimate;

interface TokenCounts {
  inputTokens: number;
  outputTokens: number;
  cacheReadInputTokens?: number;
  cacheCreationInputTokens?: number;
  inputExcludesCache?: true;
  priceUsd?: number;
}

type CostEstimate =
  | { kind: 'measured'; usd: number }
  | { kind: 'estimated'; usd: number }
  | { kind: 'free' }
  | { kind: 'unknown' };
```

`TokenCounts` uses the field names of `usage`, so a host can pass the `usage` of an `ai.chat` result after the call, or its own token estimates before the call.

### Decision order

`estimateChatCost` applies the first rule that matches:

| Order | Condition                              | Result                                       |
| ----- | -------------------------------------- | -------------------------------------------- |
| 1     | `tokens.priceUsd` is defined           | `{ kind: 'measured', usd: tokens.priceUsd }` |
| 2     | `capabilities.costPerCall` is `'none'` | `{ kind: 'free' }`                           |
| 3     | `capabilities.pricing` is absent       | `{ kind: 'unknown' }`                        |
| 4     | otherwise                              | `{ kind: 'estimated', usd }`, computed below |

Consequences:

- a measured price wins over everything, including `costPerCall: 'none'`, and a measured price of `0` gives `{ kind: 'measured', usd: 0 }`;
- `costPerCall: 'none'` gives `free` even when a `pricing` is declared;
- `costPerCall: 'metered'` without `pricing` gives `unknown`.

### The estimate

With `pricing` the declared price:

1. `read` = `max(0, cacheReadInputTokens ?? 0)`;
2. `write` = `max(0, cacheCreationInputTokens ?? 0)`;
3. `plain` = `max(0, inputTokens)` when `inputExcludesCache` is `true`, otherwise `max(0, inputTokens - read - write)`;
4. `output` = `max(0, outputTokens)`;
5. `usd` = (`plain` × `inputPerMTokUsd` + `read` × (`cachedInputPerMTokUsd` ?? `inputPerMTokUsd`) + `write` × (`cacheWritePerMTokUsd` ?? `inputPerMTokUsd`) + `output` × `outputPerMTokUsd`) / 1,000,000.

The result is not rounded.

### Worked examples

From `test/pricing.test.ts`, with the price `{ inputPerMTokUsd: 4, outputPerMTokUsd: 20, cachedInputPerMTokUsd: 0.2, cacheWritePerMTokUsd: 5 }`, one call of 1,000 uncached input tokens, 1,000,000 tokens read from the cache, 10,000 written to the cache and 2,000 output tokens:

| `tokens`                                                                                                                              | Result                                                |
| ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `{ inputTokens: 1000, outputTokens: 2000, cacheReadInputTokens: 1000000, cacheCreationInputTokens: 10000, inputExcludesCache: true }` | `estimated`, 0.004 + 0.2 + 0.05 + 0.04 = 0.294        |
| `{ inputTokens: 1011000, outputTokens: 2000, cacheReadInputTokens: 1000000, cacheCreationInputTokens: 10000 }`                        | `estimated`, 0.294 (the same call, total input shape) |

Other cases from the same test:

| `capabilities`                                             | `tokens`                                                                  | Result                                          |
| ---------------------------------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------- |
| `{ pricing: <price above> }`                               | `{ inputTokens: 10, outputTokens: 10, priceUsd: 0.5 }`                    | `{ kind: 'measured', usd: 0.5 }`                |
| `{ costPerCall: 'none' }`                                  | `{ inputTokens: 1000, outputTokens: 1000 }`                               | `{ kind: 'free' }`                              |
| `{}`                                                       | `{ inputTokens: 1000, outputTokens: 1000 }`                               | `{ kind: 'unknown' }`                           |
| `{ costPerCall: 'metered' }`                               | `{ inputTokens: 1000, outputTokens: 1000 }`                               | `{ kind: 'unknown' }`                           |
| `{ pricing: { inputPerMTokUsd: 1, outputPerMTokUsd: 2 } }` | `{ inputTokens: 1000000, outputTokens: 0, cacheReadInputTokens: 500000 }` | `estimated`, 1 (cache reads at the input price) |

## Example messages

A connector lists a metered model with a declared price and a local model with no per-call cost (an `ai.listModels` response):

```json
{
  "jsonrpc": "2.0",
  "id": 4,
  "result": {
    "models": [
      {
        "id": "acme-large",
        "displayName": "Acme Large",
        "capabilities": {
          "contextWindow": 200000,
          "maxOutput": 32000,
          "vision": true,
          "tools": "yes",
          "forcedToolChoice": "yes",
          "reasoning": true,
          "promptCache": true,
          "streaming": true,
          "pricing": {
            "inputPerMTokUsd": 3,
            "outputPerMTokUsd": 15,
            "cachedInputPerMTokUsd": 0.3,
            "cacheWritePerMTokUsd": 3.75
          },
          "costPerCall": "metered"
        },
        "origin": "declared",
        "extraSources": { "pricing": "declared", "costPerCall": "declared" }
      },
      {
        "id": "acme-local-small",
        "displayName": "Acme Local Small",
        "capabilities": {
          "contextWindow": 32000,
          "maxOutput": 4096,
          "vision": false,
          "tools": "unknown",
          "forcedToolChoice": "unknown",
          "reasoning": false,
          "promptCache": false,
          "streaming": true,
          "costPerCall": "none"
        },
        "origin": "declared"
      }
    ]
  }
}
```

An `ai.chat` response for `acme-large` that reports usage in the total input shape, without a measured price:

```json
{
  "jsonrpc": "2.0",
  "id": 9,
  "result": {
    "content": [{ "type": "text", "text": "Done." }],
    "finishReason": "stop",
    "usage": {
      "inputTokens": 12000,
      "outputTokens": 800,
      "cacheReadInputTokens": 10000,
      "cacheCreationInputTokens": 1500
    }
  }
}
```

`estimateChatCost` gives `{ kind: 'estimated', usd: 0.022125 }`: 500 plain input tokens × 3, 10,000 cache reads × 0.3, 1,500 cache writes × 3.75 and 800 output tokens × 15, divided by 1,000,000. The same usage in the other shape, `{ "inputTokens": 500, "outputTokens": 800, "cacheReadInputTokens": 10000, "cacheCreationInputTokens": 1500, "inputExcludesCache": true }`, gives the same estimate.

When the connector knows the price, it adds `priceUsd`, and the result is `{ kind: 'measured', usd: 0.0219 }`:

```json
{
  "jsonrpc": "2.0",
  "id": 10,
  "result": {
    "content": [{ "type": "text", "text": "Done." }],
    "finishReason": "stop",
    "usage": { "inputTokens": 12000, "outputTokens": 800, "priceUsd": 0.0219 }
  }
}
```

## When the cost is unknown

`estimateChatCost` returns `{ kind: 'unknown' }` exactly when no measured price is given, `costPerCall` is not `'none'`, and no `pricing` is declared. This covers a model that declares nothing, and a `metered` model without a price.

> **Unspecified.** `reasoningTokens` is not used by the estimate, and the package does not say whether reasoning tokens are included in `outputTokens`. It does not say how a host estimates token counts before a call, how it treats a call whose `usage` is absent, or how it rounds or accumulates amounts. Prices are in US dollars only.

> **Unspecified.** The price of generated images is declared separately, per size and quality (`imagePriceSchema`, see [Image generation and editing](images.md)); `estimateChatCost` does not cover it.

> **Known limitation.** `estimateChatCost` does not validate its inputs and does not detect inconsistent counts: negative counts are taken as 0, and in the total input shape, cache counts larger than `inputTokens` give 0 plain input tokens while the cache tokens are still charged.

## Exported symbols

From `@synaplug/protocol`: `estimateChatCost`, `TokenCounts`, `CostEstimate` (`pricing.ts`); `modelPricingSchema`, `ModelPricing`, `COST_PER_CALL`, `modelCapabilitiesSchema`, `ModelCapabilities`, `usageSchema`, `SOURCED_CAPABILITY_FIELDS`, `SOURCED_CAPABILITY_FIELDS_V1` (`protocol.ts`, the fields this page uses). Methods: `ai.listModels`, `ai.probeModel`, `ai.chat`.
