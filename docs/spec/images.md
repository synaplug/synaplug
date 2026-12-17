# Image generation and editing

Protocol 1.1 lets a model of the `ai.chat` family generate images and edit a given image. Image
generation is a capability of a model, not a family of its own: a connector enables it with
features of its `ai.chat` declaration, each model describes its settings in
`ModelCapabilities.imageGeneration`, and the host calls two requests, `ai.generateImage` and
`ai.editImage`. Image bytes travel as `Uint8Array` values, never as text. This page describes the
capability, both requests, the image formats and bounds, and the errors.

Source: [`imageGeneration.ts`](../../packages/protocol/src/imageGeneration.ts),
[`mockup.ts`](../../packages/protocol/src/mockup.ts) (`imageBytesSchema`, `MOCKUP_LIMITS`),
[`protocol.ts`](../../packages/protocol/src/protocol.ts) (`CORE_REQUESTS`,
`modelCapabilitiesSchema`, `providerErrorDataSchema`, `REQUEST_SCHEMAS`),
[`manifest.ts`](../../packages/protocol/src/manifest.ts) (`capabilityDeclarationSchema`),
[`jsonRpc.ts`](../../packages/protocol/src/jsonRpc.ts) (`RPC_ERRORS`),
[`rpcPeer.ts`](../../packages/protocol/src/rpcPeer.ts).

In the code, "core" names the host and "plugin" names the connector (`CORE_REQUESTS`,
`PLUGIN_REQUESTS`). This page uses "host" and "connector".

Related pages: [The `ai.chat` family](ai-chat.md), [Models](models.md), [Connector manifest](manifest.md),
[JSON-RPC envelope](json-rpc.md), [Transport](transport.md), [Pricing](pricing.md),
[The `design.mockup` family](design-mockup.md).

## Overview

| Method             | Direction         | Params schema               | Result schema               | Since |
| ------------------ | ----------------- | --------------------------- | --------------------------- | ----- |
| `ai.generateImage` | host to connector | `generateImageParamsSchema` | `generateImageResultSchema` | 1.1   |
| `ai.editImage`     | host to connector | `editImageParamsSchema`     | `generateImageResultSchema` | 1.1   |

Both methods are listed in `CORE_REQUESTS` (requests from the host to the connector) and in
`IMAGE_REQUEST_SCHEMAS`, which `REQUEST_SCHEMAS` includes. They are absent from the frozen copy of
protocol 1.0 (`test/frozen/protocol-v1.0.frozen.json`): a 1.0 connector answers them with
`METHOD_NOT_FOUND` (see [Errors](#errors)).

`IMAGE_REQUEST_SCHEMAS` maps each method to its pair of schemas:

```ts
IMAGE_REQUEST_SCHEMAS = {
  'ai.generateImage': { params: generateImageParamsSchema, result: generateImageResultSchema },
  'ai.editImage': { params: editImageParamsSchema, result: generateImageResultSchema },
};
```

## Enabling image generation

Image generation is enabled at two levels.

**Connector level: manifest features.** `AI_CHAT_IMAGE_FEATURES` names the two features of the
`ai.chat` family that enable the methods:

| Key          | Feature            | Enables            |
| ------------ | ------------------ | ------------------ |
| `generation` | `image-generation` | `ai.generateImage` |
| `edit`       | `image-edit`       | `ai.editImage`     |

A connector lists them in the `features` of its `ai.chat` capability declaration
(`capabilityDeclarationSchema`: at most 64 features of at most 64 characters each; see
[Families and capabilities](manifest.md#families-and-capabilities)):

```json
{ "family": "ai.chat", "version": 1, "features": ["image-generation", "image-edit"] }
```

The host calls `ai.generateImage` only on a connector that declares `image-generation`, and
`ai.editImage` only on a connector that declares `image-edit`.

**Model level: capabilities.** A model that generates images carries an `imageGeneration` object
in its `ModelCapabilities` (`modelCapabilitiesSchema`), in the results of `ai.listModels` and
`ai.probeModel` and in the `capabilities` of `ai.chat`. The field is optional; when it is absent,
the model does not generate images. A model that produces only images also sets `text: false`:
the host then routes no text request (`ai.chat`) to it. When `text` is absent, it means `true`.

Editing a given image requires both `supportsEdit: true` on the model and the `image-edit`
feature on the connector.

The origin of `imageGeneration` and `text` is tracked in `extraSources`, never in `sources`:
`sources` only accepts the closed list of v1 keys (`SOURCED_CAPABILITY_FIELDS_V1`), and a 1.0 peer
rejects any other key there (see [Origin per field](models.md#origin-per-field)).

> **Unspecified.** The package exports no function that reads the `ai.chat` features (unlike
> `mockupCapabilitiesOf` for `design.mockup`), so nothing in the package enforces the rule above.
> It does not say whether `image-edit` without `image-generation` is meaningful, what a host does
> with `supportsEdit: true` when `image-edit` is not declared, or what a host does with an
> `imageGeneration` capability on a connector that declares neither feature.

## The image generation capability

`imageGenerationCapabilitySchema`, type `ImageGenerationCapability`, the value of
`ModelCapabilities.imageGeneration`:

| Field                     | Type                    | Required | Constraints       | Meaning                                                                                         |
| ------------------------- | ----------------------- | -------- | ----------------- | ----------------------------------------------------------------------------------------------- |
| `sizes`                   | array of setting values | yes      | 1 to 32 items     | The accepted values of `size`.                                                                  |
| `qualities`               | array of setting values | yes      | 0 to 32 items     | The accepted values of `quality`.                                                               |
| `outputFormats`           | array of setting values | yes      | 0 to 32 items     | The accepted values of `outputFormat`.                                                          |
| `supportsTransparency`    | boolean                 | yes      |                   | The model can produce a transparent background.                                                 |
| `supportsEdit`            | boolean                 | yes      |                   | The model can edit a given image (`ai.editImage`), if the connector also declares `image-edit`. |
| `supportsMultipleOutputs` | boolean                 | yes      |                   | The model can return several images for one call.                                               |
| `maxImagesPerCall`        | integer                 | yes      | 1 to 16           | The most images one call may request.                                                           |
| `approxLatencySeconds`    | number                  | yes      | 0 to 3,600        | The approximate duration of one call, in seconds.                                               |
| `maxReferenceImages`      | integer                 | no       | 0 to 16           | Reference images accepted per call. Absent: none.                                               |
| `priceUsd`                | array of image prices   | no       | at most 128 items | The price of one image, by size and quality. Absent: unknown price, never zero.                 |

A **setting value** is a string matching `^[a-z0-9:x._-]{1,32}$` with the case-insensitive flag:
1 to 32 characters among ASCII letters, digits, `:`, `.`, `_` and `-`. Examples: `1024x1024`,
`auto`, `16:9`, `high`, `png`, `transparent`.

An **image price** (`imagePriceSchema`):

| Field     | Type          | Required | Constraints | Meaning                                                                    |
| --------- | ------------- | -------- | ----------- | -------------------------------------------------------------------------- |
| `size`    | setting value | yes      |             | The size this price applies to.                                            |
| `quality` | setting value | no       |             | The quality this price applies to. Absent: the model has only one quality. |
| `usd`     | number        | yes      | 0 to 1,000  | The price of one image, in US dollars.                                     |

Sizes, qualities, output formats and backgrounds are bounded strings, never closed lists. A closed
list would make a new value a validation failure for an older peer; an open string lets a new
value pass through it.

Example: an `ai.listModels` response with one model that only produces images.

```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "result": {
    "models": [
      {
        "id": "acme-image-1",
        "displayName": "Acme Image 1",
        "capabilities": {
          "contextWindow": 4096,
          "maxOutput": 1,
          "vision": true,
          "tools": "no",
          "forcedToolChoice": "no",
          "reasoning": false,
          "promptCache": false,
          "streaming": false,
          "text": false,
          "imageGeneration": {
            "sizes": ["1024x1024", "1536x1024", "auto"],
            "qualities": ["low", "high"],
            "outputFormats": ["png", "jpeg"],
            "supportsTransparency": true,
            "supportsEdit": true,
            "supportsMultipleOutputs": true,
            "maxImagesPerCall": 4,
            "approxLatencySeconds": 30,
            "maxReferenceImages": 4,
            "priceUsd": [
              { "size": "1024x1024", "quality": "low", "usd": 0.02 },
              { "size": "1024x1024", "quality": "high", "usd": 0.17 }
            ]
          },
          "costPerCall": "metered"
        },
        "origin": "declared",
        "extraSources": { "imageGeneration": "declared", "text": "declared" }
      }
    ]
  }
}
```

> **Known limitation.** In the reference zod schema the setting value pattern is
> case-insensitive, so `1024X1024` is valid. The generated JSON Schema
> (`schemas/protocol-v1.2.schema.json`) carries the same pattern without the flag, so a JSON
> Schema validator rejects upper-case letters. An implementation that relies on the JSON Schema
> accepts fewer values than the reference implementation.

> **Unspecified.** The meaning of `approxLatencySeconds` beyond "approximate" (median, worst
> case), and the relation between `supportsMultipleOutputs` and `maxImagesPerCall` (for example
> `supportsMultipleOutputs: false` with `maxImagesPerCall: 4`), are not defined. The schema
> does not check that `priceUsd` entries use values listed in `sizes` and `qualities`, nor that
> their (`size`, `quality`) pairs are unique.

## Limits

`IMAGE_GENERATION_LIMITS`:

| Key               | Value                                | Applies to                                                         |
| ----------------- | ------------------------------------ | ------------------------------------------------------------------ |
| `promptChars`     | 65,536 (`MOCKUP_LIMITS.promptChars`) | Length of `prompt` and `revisedPrompt`.                            |
| `imagesPerCall`   | 16                                   | `n`, `maxImagesPerCall`, the `images` of a result, `usage.images`. |
| `referenceImages` | 16                                   | Items of `references`, and `maxReferenceImages`.                   |
| `referenceBytes`  | 67,108,864 (64 MiB)                  | All `references` of one call, combined.                            |
| `resultBytes`     | 134,217,728 (128 MiB)                | All images of one result, combined.                                |
| `listedValues`    | 32                                   | Items of `sizes`, `qualities` and `outputFormats`.                 |
| `prices`          | 128                                  | Items of `priceUsd` in the capability.                             |

Each single image (a reference, the image to edit, or a returned image) is also bounded by
`MOCKUP_LIMITS.imageBytes`: 26,214,400 bytes (25 MiB).

## Image bytes

Every image in these two methods is validated by `imageBytesSchema` (defined in `mockup.ts` and
shared with the [`design.mockup` family](design-mockup.md)):

- the value MUST be a `Uint8Array` instance; a Node.js `Buffer` is one and is accepted; other
  typed arrays (`Uint8ClampedArray`, for example) and strings, base64 included, are rejected;
- its `byteLength` MUST NOT exceed 26,214,400 bytes (25 MiB).

The combined bounds (`referenceBytes`, `resultBytes`) are checked by refinements of the zod
schemas, with the messages `reference images too large in total` and `images too large in total`.

This differs from the [image content blocks](ai-chat.md#image) of `ai.chat`, which carry base64
text (`PROTOCOL_LIMITS.imageBase64Chars`).

> **Unspecified.** How a `Uint8Array` travels on the wire is not defined. JSON has no binary type:
> a `Uint8Array` serialized with `JSON.stringify` becomes an object such as `{"0":137,"1":80}`,
> which `imageBytesSchema` rejects after `JSON.parse`. These methods therefore need a channel that
> carries `Uint8Array` values as such; the package defines none (see
> [Binary values](transport.md#binary-values); the informative Node.js binding uses
> [structured clone](transport.md#structured-clone)). The generated JSON Schema represents bytes
> as the empty schema `{}`, which accepts any value, and cannot express the combined byte
> refinements.

### Host-side validation

The schemas check only the type and the 25 MiB bound. The package documentation states that,
before any use, the host also validates every image it receives:

- the format is read from the file header, not from `mediaType`, and only PNG and JPEG are
  accepted;
- an image over 40 megapixels is refused, and this is checked before any decoding;
- the image is then re-encoded.

So although `mediaType` accepts any `image/*` type, only PNG and JPEG files pass a host that
applies this validation. The package performs none of these checks, and a connector cannot
assume that a given host performs them.

> **Unspecified.** The package does not implement these checks. It does not say how the
> host reports an image that fails them (an error for the whole call, or the image dropped), nor
> whether the host also checks the images it sends (`references`, `image`).

## ai.generateImage

Generates `n` images from a prompt. Sent by the host to the connector.

### Params

`generateImageParamsSchema`, type `GenerateImageParams`:

| Field          | Type                 | Required | Constraints                                            | Meaning                                     |
| -------------- | -------------------- | -------- | ------------------------------------------------------ | ------------------------------------------- |
| `connectionId` | string               | yes      | length 1 to 256                                        | The connection to use.                      |
| `model`        | string               | yes      | length 1 to 256                                        | The model id, as listed by `ai.listModels`. |
| `prompt`       | string               | yes      | length 1 to 65,536                                     | The text prompt.                            |
| `size`         | setting value        | yes      |                                                        | The requested size.                         |
| `quality`      | setting value        | no       |                                                        | The requested quality.                      |
| `outputFormat` | setting value        | no       |                                                        | The requested output format.                |
| `background`   | setting value        | no       |                                                        | The requested background (`transparent`…).  |
| `n`            | integer              | yes      | 1 to 16                                                | The number of images requested.             |
| `references`   | array of image bytes | no       | at most 16 items; at most 64 MiB combined              | Reference images.                           |
| `seed`         | integer              | no       | 0 to 9,007,199,254,740,991 (`Number.MAX_SAFE_INTEGER`) | A seed for the provider.                    |

Example request, without reference images:

```json
{
  "jsonrpc": "2.0",
  "id": 12,
  "method": "ai.generateImage",
  "params": {
    "connectionId": "conn-1",
    "model": "acme-image-1",
    "prompt": "A flat illustration of a lighthouse at dusk",
    "size": "1024x1024",
    "quality": "high",
    "outputFormat": "png",
    "background": "transparent",
    "n": 2,
    "seed": 42
  }
}
```

> **Unspecified.** The schema does not tie the params to the model's capability: it does not
> check that `size`, `quality` and `outputFormat` are listed in the capability, that `n` is at most
> `maxImagesPerCall`, that `references` has at most `maxReferenceImages` items, or that
> `background: "transparent"` requires `supportsTransparency`. What a connector does with a value
> its model does not list, and the provider's default when `quality`, `outputFormat` or
> `background` is absent, are not defined. The meaning of `seed` (reproducibility) is not defined.

### Result

`generateImageResultSchema`, type `GenerateImageResult`:

| Field           | Type                      | Required | Constraints                                | Meaning                                     |
| --------------- | ------------------------- | -------- | ------------------------------------------ | ------------------------------------------- |
| `images`        | array of generated images | yes      | at most 16 items; at most 128 MiB combined | The returned images.                        |
| `revisedPrompt` | string                    | no       | length at most 65,536                      | A revised prompt reported by the connector. |
| `usage`         | image usage               | yes      |                                            | What the call consumed.                     |

A **generated image** (`generatedImageSchema`):

| Field       | Type        | Required | Constraints                          | Meaning                                                                   |
| ----------- | ----------- | -------- | ------------------------------------ | ------------------------------------------------------------------------- |
| `data`      | image bytes | yes      | `Uint8Array`, at most 25 MiB         | The image file.                                                           |
| `mediaType` | string      | yes      | matches `^image\/[a-z0-9.+-]{1,32}$` | The media type the connector announces. The host is expected to check it. |

**Image usage** (`imageUsageSchema`):

| Field      | Type    | Required | Constraints    | Meaning                                                            |
| ---------- | ------- | -------- | -------------- | ------------------------------------------------------------------ |
| `images`   | integer | yes      | 0 to 16        | The number of images billed or produced.                           |
| `priceUsd` | number  | no       | 0 to 1,000,000 | The price of the call in US dollars, if known. Absent is not zero. |

Example response. It holds `Uint8Array` values, so it is shown as a JavaScript value, not as JSON
(see [Image bytes](#image-bytes)):

```js
const response = {
  jsonrpc: '2.0',
  id: 12,
  result: {
    images: [
      {
        data: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        mediaType: 'image/png',
      },
      {
        data: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        mediaType: 'image/png',
      },
    ],
    usage: { images: 2, priceUsd: 0.34 },
  },
};
```

> **Unspecified.** The schema accepts an empty `images` array and does not tie `images.length`,
> `usage.images` and `n` together: what an empty result or fewer images than requested means is
> not defined. The meaning of `usage.images` (images billed or images returned) is not defined
> either. `revisedPrompt` is documented only by its name and bound.

## ai.editImage

Edits a given image according to a prompt. Sent by the host to the connector.

### Params

`editImageParamsSchema`, type `EditImageParams`: every field of
[`ai.generateImage`](#params), with the same types and bounds, plus:

| Field   | Type        | Required | Constraints                  | Meaning            |
| ------- | ----------- | -------- | ---------------------------- | ------------------ |
| `image` | image bytes | yes      | `Uint8Array`, at most 25 MiB | The image to edit. |

`image` does not count toward the 64 MiB bound of `references`.

Example request, shown as a JavaScript value because it holds bytes:

```js
const request = {
  jsonrpc: '2.0',
  id: 13,
  method: 'ai.editImage',
  params: {
    connectionId: 'conn-1',
    model: 'acme-image-1',
    prompt: 'Replace the sky with a starry night',
    size: '1024x1024',
    n: 1,
    image: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]),
  },
};
```

### Result

The same as `ai.generateImage`: `generateImageResultSchema`.

> **Unspecified.** There is no mask field: how the area to edit is chosen is left to the prompt and
> the provider. How `size` relates to the size of `image` is not defined.

## Pricing

Two prices are involved, and neither is ever made up:

- the declared price, `imageGeneration.priceUsd`: the price of one image for a size and, when
  given, a quality. When it is absent, the price is unknown, not zero;
- the observed price, `usage.priceUsd` in the result: the price of the call, when the connector
  knows it. Absent is not zero.

`ModelCapabilities.costPerCall` (`metered` or `none`) also applies to image models.

> **Unspecified.** [`estimateChatCost`](pricing.md#estimatechatcost) (`pricing.ts`) covers text
> calls only. The package does
> not define how a host estimates the cost of an image call from `priceUsd` (for example
> `n` times the matching price), which entry applies when `quality` is absent from the request, or
> how `costPerCall` combines with `priceUsd`.

## Errors

The [reference peer](reference-peer.md) (`RpcPeer`) and the JSON-RPC codes (`RPC_ERRORS`, see
[Error codes](json-rpc.md#error-codes)) give these outcomes:

| Case                                                                   | Code                                                  | Sent by                                                                                                                                             |
| ---------------------------------------------------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| The connector does not accept or does not serve the method             | `METHOD_NOT_FOUND` -32601                             | connector                                                                                                                                           |
| The params fail `generateImageParamsSchema` or `editImageParamsSchema` | `INVALID_PARAMS` -32602                               | connector (the reference peer also refuses to send them)                                                                                            |
| The provider refused or failed                                         | `PROVIDER_ERROR` -32001, `data` a `ProviderErrorData` | connector                                                                                                                                           |
| The host cancelled the call (`$/cancelRequest`)                        | `REQUEST_CANCELLED` -32800                            | host, locally and at once (the connector also answers `REQUEST_CANCELLED` if its handler fails after the abort; the host ignores any late response) |
| The connector's handler returned a result outside the schema           | `INTERNAL_ERROR` -32603                               | connector                                                                                                                                           |

A received result that fails `generateImageResultSchema` is a protocol error: the reference peer
calls `onProtocolError` and rejects the pending call locally.

### Moderation refusals

A moderation refusal has no error class of its own. The connector reports it as a
`PROVIDER_ERROR` ([provider error data](json-rpc.md#provider-error-data)) whose `data.kind` is `INVALID_REQUEST` and whose `data.providerCode` is
`content_policy_violation`. The package documentation states that the host classifies it as a
policy refusal and does not retry.

```json
{
  "jsonrpc": "2.0",
  "id": 12,
  "error": {
    "code": -32001,
    "message": "The provider refused the prompt.",
    "data": { "kind": "INVALID_REQUEST", "status": 400, "providerCode": "content_policy_violation" }
  }
}
```

> **Unspecified.** The package implements no classification of `ProviderErrorData` for image
> calls and defines no other `providerCode` value. The reference peer does not validate `data`
> against `providerErrorDataSchema`.

## Compatibility with protocol 1.0

- `ai.generateImage` and `ai.editImage` are new methods: a 1.0 connector answers
  `METHOD_NOT_FOUND`.
- `imageGeneration` and `text` are new optional fields of `ModelCapabilities`: a 1.0 peer accepts
  them (`test/protocolCompat.test.ts`).
- Their origins travel in `extraSources`, an open record, never as new keys of `sources`.

## Exported symbols

| Symbol                                                         | Kind         | Described in                                                        |
| -------------------------------------------------------------- | ------------ | ------------------------------------------------------------------- |
| `AI_CHAT_IMAGE_FEATURES`                                       | constant     | [Enabling image generation](#enabling-image-generation)             |
| `IMAGE_GENERATION_LIMITS`                                      | constant     | [Limits](#limits)                                                   |
| `imagePriceSchema`                                             | schema       | [The image generation capability](#the-image-generation-capability) |
| `imageGenerationCapabilitySchema`, `ImageGenerationCapability` | schema, type | [The image generation capability](#the-image-generation-capability) |
| `generateImageParamsSchema`, `GenerateImageParams`             | schema, type | [ai.generateImage](#aigenerateimage)                                |
| `editImageParamsSchema`, `EditImageParams`                     | schema, type | [ai.editImage](#aieditimage)                                        |
| `generatedImageSchema`                                         | schema       | [Result](#result)                                                   |
| `imageUsageSchema`                                             | schema       | [Result](#result)                                                   |
| `generateImageResultSchema`, `GenerateImageResult`             | schema, type | [Result](#result)                                                   |
| `IMAGE_REQUEST_SCHEMAS`                                        | constant     | [Overview](#overview)                                               |
