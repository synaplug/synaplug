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

const root = join(import.meta.dirname, '..');
const bundles = {
  published: join(root, 'dist', 'connectors', 'published.mjs'),
  proposed: join(root, 'dist', 'connectors', 'proposed.mjs'),
  // Without the SDK: it answers with what its settings say, whatever the schemas are.
  faulty: join(root, '..', 'reasoning-effort', 'peers', 'faulty-connector.mjs'),
};
export type Connector = keyof typeof bundles;
/** Both hosts behind the proposed types: the published one drops the new member at run time. */
const hosts = {
  published: openPublished as unknown as typeof openProposed,
  proposed: openProposed,
};

/** `inferences`: the requests that reached the provider. */
export async function startProvider() {
  const inferences: Array<{ method: string; model: string; effort: string | null }> = [];
  const server = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    inferences.push(JSON.parse(body) as (typeof inferences)[number]);
    response.end();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as { port: number };
  return { url: `http://127.0.0.1:${port}`, inferences, stop: () => server.close() };
}

const { publicKey, privateKey } = generateKeyPairSync('ed25519');
export const connectionId = 'first';

export function openSession(
  host: keyof typeof hosts,
  connector: Connector,
  settings: Record<string, unknown>,
  diagnostic?: HostOptions['diagnostic'],
): Promise<Session> {
  const { zip } = pack({
    manifest: {
      format: 'synaplug/1',
      id: 'acme.evidence',
      version: '1.0.0',
      publisher: { id: 'acme', name: 'Acme' },
      name: { en: 'Evidence' },
      protocol: '^1.1.0',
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
    connections: [{ id: connectionId, name: 'First', settings: {}, secretsSet: [] }],
    approve: () => true,
    settings,
    diagnostic,
  });
}

interface Answer {
  result?: unknown;
  error?: { code: number; message: string };
}

/** A host that checks nothing: it sends any message and returns the raw answer. */
export async function openRaw(settings: Record<string, unknown>) {
  const child = fork(bundles.proposed, [], {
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
  await call('initialize', {
    protocol: 1,
    protocolVersion: '1.2.0',
    product: { id: 'raw-host', api: '1.0.0', version: '1.0.0' },
    locale: 'en',
    families: ['ai.chat'],
    settings,
    connections: [],
  });
  return {
    call,
    stop: async () => {
      // Not `close`: Node.js does not emit it when the parent closes the channel.
      const exited = once(child, 'exit');
      child.disconnect();
      await exited;
    },
  };
}
