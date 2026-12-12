import { installNetGuard } from '../src/netGuard.js';
import { expect, test, vi } from 'vitest';
import {
  definePlugin,
  providerError,
  RpcPeer,
  RPC_ERRORS,
  PLUGIN_NOTIFICATIONS,
  PLUGIN_REQUESTS,
  SDK_VERSION,
  type PluginContext,
} from '../src/index.js';

const chat = {
  connectionId: 'test',
  model: 'echo',
  request: { systemPrompt: '', messages: [], stream: true },
};
async function setup() {
  let receive!: (input: unknown) => void;
  let context!: PluginContext;
  const cancel = vi.fn();
  const exit = vi.fn();
  const host = new RpcPeer({
    send: (m) => queueMicrotask(() => receive(m)),
    accepts: { requests: PLUGIN_REQUESTS, notifications: PLUGIN_NOTIFICATIONS },
    newAbortController: () => new AbortController(),
    onProtocolError: (detail) => {
      throw new Error(detail);
    },
  });
  const messages: unknown[] = [];
  const { ready } = definePlugin(
    {
      initialize(ctx) {
        context = ctx;
      },
      families: {
        'ai.chat': {
          async listModels(ctx, { connectionId }) {
            if (!ctx.connection(connectionId))
              throw providerError('No connection', { kind: 'AUTH_ERROR' });
            return { models: [] };
          },
          async testConnection() {
            return { state: 'ok' };
          },
          async chat(_, params, { signal, emitDelta }) {
            if (params.model === 'oversized') emitDelta('a'.repeat(1048577));
            if (params.model === 'error')
              throw providerError('a'.repeat(4097), { kind: 'NETWORK_ERROR' });
            if (params.model === 'slow')
              await new Promise<void>((resolve) => {
                signal.addEventListener(
                  'abort',
                  () => {
                    cancel();
                    resolve();
                  },
                  { once: true },
                );
                emitDelta('first');
              });
            emitDelta('ab');
            emitDelta('');
            emitDelta('cd');
            return { content: [{ type: 'text', text: 'abcd' }], finishReason: 'stop' };
          },
        },
      },
    },
    {
      wire: {
        onMessage(fn) {
          receive = fn;
        },
        send(m) {
          messages.push(m);
          queueMicrotask(() => host.receive(m));
        },
      },
      exit,
      dataDir: 'example-data',
    },
  );
  await ready;
  const init = await host.request('initialize', {
    protocol: 1,
    product: { id: 'test-host', version: '1.0.0', api: '1.0.0' },
    families: ['ai.chat'],
    locale: 'en',
    connections: [{ id: 'test', name: 'Test', secretsSet: [], settings: {} }],
    settings: {},
  });
  return { host, init, context, exit, receive, messages, cancel };
}

test('negotiates the family and refreshes the connection view', async () => {
  const { init, context, host } = await setup();
  expect(init).toMatchObject({
    families: [{ family: 'ai.chat', version: 1 }],
    sdkVersion: SDK_VERSION,
  });
  expect(context.protocolVersion).toBe('1.0.0');
  expect(context.dataDir).toBe('example-data');
  expect(await host.request('ai.listModels', { connectionId: 'test' })).toEqual({ models: [] });
  host.notify('connections.changed', { connections: [] });
  await expect(host.request('ai.listModels', { connectionId: 'test' })).rejects.toMatchObject({
    code: RPC_ERRORS.PROVIDER_ERROR,
    data: { kind: 'AUTH_ERROR' },
  });
  expect(context.connections()).toEqual([]);
  await expect(
    host.request('ai.probeModel', { connectionId: 'test', model: 'echo' }),
  ).rejects.toMatchObject({ code: RPC_ERRORS.METHOD_NOT_FOUND });
});
test('streams in order, ignores empty deltas and routes requests to the host', async () => {
  const { host, context } = await setup();
  host.handle('host.secrets.get', () => ({ value: null }));
  expect(await context.secrets.get('test', 'token')).toBeNull();
  const seen: string[] = [];
  host.on('ai.delta', (d) => seen.push(d.text));
  const result = await host.request('ai.chat', chat);
  expect(seen).toEqual(['ab', 'cd']);
  expect(result.content).toEqual([{ type: 'text', text: 'abcd' }]);
});
test('stops emitting on cancellation and keeps the channel open', async () => {
  const { host, cancel } = await setup();
  const controller = new AbortController();
  const seen: string[] = [];
  host.on('ai.delta', (d) => {
    seen.push(d.text);
    controller.abort();
  });
  await expect(
    host.request('ai.chat', { ...chat, model: 'slow' }, controller.signal),
  ).rejects.toMatchObject({ code: RPC_ERRORS.REQUEST_CANCELLED });
  expect(await host.request('$/ping', undefined)).toEqual({ ok: true });
  expect(cancel).toHaveBeenCalledOnce();
  expect(seen).toEqual(['first']);
});
test('distinguishes malformed params from a broken channel', async () => {
  const { receive, exit, messages } = await setup();
  receive({ jsonrpc: '2.0', id: 10, method: '$/ping', params: {} });
  expect(messages.at(-1)).toMatchObject({ error: { code: RPC_ERRORS.INVALID_PARAMS } });
  expect(exit).not.toHaveBeenCalled();
  receive(null);
  expect(exit).toHaveBeenCalledWith(70);
});

test('keeps malformed diagnostics and oversized fragments off the channel', async () => {
  const { host, context, messages } = await setup();
  const count = messages.length;
  context.log('info', 'example', undefined, { value: 'a'.repeat(1025) });
  expect(messages).toHaveLength(count);
  await expect(host.request('ai.chat', { ...chat, model: 'oversized' })).rejects.toMatchObject({
    code: RPC_ERRORS.INVALID_PARAMS,
  });
  await expect(host.request('ai.chat', { ...chat, model: 'error' })).rejects.toMatchObject({
    code: RPC_ERRORS.PROVIDER_ERROR,
    message: 'a'.repeat(4096),
  });
  expect(await host.request('$/ping', undefined)).toEqual({ ok: true });
});
test('reports only origins and refuses redirects in the loopback test hook', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response());
  const target: { fetch: typeof globalThis.fetch } = { fetch };
  const report = vi.fn();
  installNetGuard(target, report);
  await expect(target.fetch('https://example.org/path?field=test')).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
  expect(report).toHaveBeenCalledWith({
    api: 'fetch',
    url: 'https://example.org',
    method: 'GET',
    allowed: false,
  });
  await target.fetch('http://127.0.0.1/', { redirect: 'follow' });
  expect(fetch).toHaveBeenCalledWith('http://127.0.0.1/', { redirect: 'error' });
});
