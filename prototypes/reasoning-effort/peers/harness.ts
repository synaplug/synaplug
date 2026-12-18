/** What the tests share: the fake provider, the signed packages, the two hosts and a raw peer. */
import { fork } from 'node:child_process';
import { generateKeyPairSync, sign } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { openConnector as openPublished } from '@synaplug/host';
import { pack } from '@synaplug/sdk/pack';
import {
  openConnector as openProposed,
  type HostOptions,
  type Session,
} from '../dist/next/packages/host/dist/index.js';
import type { Levels } from './connector.js';

const root = join(import.meta.dirname, '..');
const bundles = {
  published: join(root, 'dist', 'connectors', 'published.mjs'),
  proposed: join(root, 'dist', 'connectors', 'proposed.mjs'),
  faulty: join(root, 'peers', 'faulty-connector.mjs'),
};
export type Connector = keyof typeof bundles;
/** Both hosts behind the proposed types: the published one refuses the new method at run time. */
const hosts = {
  published: openPublished as unknown as typeof openProposed,
  proposed: openProposed,
};

export interface Call {
  method: string;
  model: string;
  effort: string | null;
}

/** `inferences`: what reached the provider. `received`: what reached the faulty connector. */
export async function startProvider() {
  const inferences: Call[] = [];
  const received: Call[] = [];
  const server = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    const call = JSON.parse(body) as Call;
    (request.url === '/received' ? received : inferences).push(call);
    // The level the provider says it applied. `JSON.stringify` drops it when it is undefined.
    let effort: string | null | undefined = call.effort;
    if (call.model === 'substituted') effort = 'low';
    if (call.model === 'unreported') effort = undefined;
    response.end(JSON.stringify({ effort }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as { port: number };
  return {
    url: `http://127.0.0.1:${port}`,
    inferences,
    received,
    reset: () => void (inferences.splice(0), received.splice(0)),
    stop: () => server.close(),
  };
}

const { publicKey, privateKey } = generateKeyPairSync('ed25519');
export const CONNECTIONS = ['first', 'second'] as const;

export function openSession(
  host: keyof typeof hosts,
  connector: Connector,
  settings: Record<string, unknown>,
  {
    protocol = '^1.1.0',
    diagnostic,
  }: { protocol?: string; diagnostic?: HostOptions['diagnostic'] } = {},
): Promise<Session> {
  const { zip } = pack({
    manifest: {
      format: 'synaplug/1',
      id: 'acme.effort',
      version: '1.0.0',
      publisher: { id: 'acme', name: 'Acme' },
      name: { en: 'Effort' },
      protocol,
      entry: { runtime: 'node', main: 'main.mjs' },
      capabilities: [{ family: 'ai.chat', version: 1 }],
      connection: { multiple: true, fields: [] },
      permissions: { network: ['loopback'], oauth: false, storage: false },
    },
    files: new Map([['main.mjs', readFileSync(bundles[connector])]]),
    signature: (bytes) =>
      JSON.stringify({
        alg: 'ed25519',
        keyId: 'test',
        sig: sign(null, bytes, privateKey).toString('base64'),
      }),
  });
  return hosts[host](zip, {
    version: '1.0.0',
    product: { id: 'test-host', api: '1.0.0', families: { 'ai.chat': 1 } },
    keys: new Map([['test', { publisher: 'acme', publicKey }]]),
    connections: CONNECTIONS.map((id) => ({ id, name: id, settings: {}, secretsSet: [] })),
    approve: () => true,
    settings,
    diagnostic,
  });
}

export const chat = (model: string, reasoningEffort?: string, connectionId: string = 'first') => ({
  connectionId,
  model,
  request: {
    systemPrompt: '',
    messages: [],
    stream: true,
    ...(reasoningEffort !== undefined && { reasoningEffort }),
  },
});

interface Answer {
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

/** A host that checks nothing: it sends any message and returns the raw answer. */
export async function openRaw(
  connector: Exclude<Connector, 'faulty'>,
  settings: { provider: string; levels: Levels; withoutEffort?: boolean; slowList?: boolean },
) {
  const child = fork(bundles[connector], [], {
    execArgv: [],
    serialization: 'advanced',
    stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
  });
  const waiting = new Map<number, (answer: Answer) => void>();
  child.on('message', (message: Answer & { id?: number }) => {
    if (message.id !== undefined) waiting.get(message.id)?.(message);
  });
  let last = 0;
  const call = (method: string, params: unknown) =>
    new Promise<Answer>((resolve) => {
      waiting.set(++last, resolve);
      child.send({ jsonrpc: '2.0', id: last, method, params });
    });
  const initialized = await call('initialize', {
    protocol: 1,
    protocolVersion: '1.2.0',
    product: { id: 'raw-host', api: '1.0.0', version: '1.0.0' },
    locale: 'en',
    families: ['ai.chat'],
    settings,
    connections: [],
  });
  return {
    initialized: initialized.result as Session['initialized'],
    call,
    notify: (method: string, params: unknown) => child.send({ jsonrpc: '2.0', method, params }),
    stop: async () => {
      // Not `close`: Node.js does not emit it when the parent closes the channel.
      const exited = once(child, 'exit');
      child.disconnect();
      await exited;
    },
  };
}
