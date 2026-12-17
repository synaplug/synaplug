# @synaplug/sdk

Write an ESM connector for Synaplug 1.2. Use Node.js 22.18 or later. Install the SDK with
its peers `@synaplug/protocol` 1.2 and `zod` 4.3.4 or later in the 4.x series.

TypeScript users should install `@types/node` for their target runtime.

## Serve a connector

Start the module in a child process with a Node IPC channel. A host sends the connection
metadata and handles secret requests. Supply a `wire` and an `exit` callback to test in memory.
The runtime also supports a utility process that receives a `synaplug:port` message port.

```js
import { definePlugin } from '@synaplug/sdk';

const { ready } = definePlugin({
  families: {
    'ai.chat': {
      async listModels() {
        return { models: [] };
      },
      async testConnection() {
        return { state: 'ok' };
      },
      async chat(ctx, { request }, { signal, emitDelta }) {
        signal.throwIfAborted();
        if (request.stream) emitDelta('Hello');
        return { content: [{ type: 'text', text: 'Hello' }], finishReason: 'stop' };
      },
    },
  },
});
await ready;
```

This short example answers direct calls and advertises no model. Define model entries for
discovery. The SDK also dispatches optional image operations and the design.mockup family.
Only advertise implemented features. Pass the abort signal to provider operations. Use
`providerError` with a safe public message and a protocol error kind. Errors and log entries
can reach the host. Keep credentials out of them.

## Offer explicit effort levels

Add `chatWithEffort` to the family when the provider accepts levels that `low`, `medium` and `high` do
not name. The SDK then advertises the method to the host. Give the levels of each model in
`reasoningEffortLevels`, as the provider writes them.

```js
async chatWithEffort(ctx, { model, request }, { signal, emitDelta }) {
  const reply = await callProvider(model, request, { effort: request.reasoningEffort, signal });
  // The level the provider says it applied, if it says one. Never copy it from the request.
  return { ...reply.result, reportedReasoningEffort: reply.effort };
}
```

The SDK calls it only with a level that the current list gives for the model. It lists the models by
itself when it has no list, and forgets every list when the connections change. Forward the exact
level or fail. When `reportedReasoningEffort` differs from the requested level, the SDK fails the call
with `providerCode` `reasoning_effort_mismatch`. A level that the host receives back was confirmed.

## Say what you know about a model

`capabilities` needs a value for every field. Add `evidence` to an entry to give only what is known:
facts about the model in `native`, and what the connector can carry in `adapter`. Leave out the rest.

```js
evidence: {
  native: { vision: { value: true, source: 'declared' } },
  adapter: { vision: false, streaming: true },
}
```

The SDK lowers `capabilities` to what the evidence allows, so that an older host is never told more.
A malformed entry fails the whole list. The error names the model and the member.

Older hosts ignore both additions. Keep `"protocol": "^1.1.0"` in the manifest to serve them.

## Build a package

Bundle the connector and its runtime dependencies for Node first. The packer accepts a
manifest object and a map of relative file names to bytes.

```js
import { pack } from '@synaplug/sdk/pack';
import { readFile, writeFile } from 'node:fs/promises';

const manifest = JSON.parse(await readFile('manifest.json', 'utf8'));
const files = new Map([[manifest.entry.main, await readFile(manifest.entry.main)]]);
const { zip } = pack({ manifest, files });
await writeFile('echo.synaplug', zip);
```

The optional synchronous `signature` callback receives the exact manifest bytes including
the file digests. It returns the contents of `signature.json` as a string. Keep signing keys
outside the connector. The host checks compatibility, signatures and permissions.

The optional `SYNAPLUG_NET_GUARD=loopback` test hook wraps global fetch and rejects redirects and reports origins
to the host. It cannot isolate untrusted code or restrict every network API.

## License

[MIT](LICENSE)
