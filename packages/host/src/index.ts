import type { Buffer } from 'node:buffer';
import {
  PLUGIN_NOTIFICATIONS,
  PLUGIN_REQUESTS,
  RPC_ERRORS,
  RpcCallError,
  RpcPeer,
  SYNAPLUG_PROTOCOL,
  SYNAPLUG_PROTOCOL_API,
  effortLevelsOf,
  needsConsent,
  PROTOCOL_LIMITS,
  type ConnectionView,
  type CoreRequestMethod,
  type DeltaParams,
  type InitializeResult,
  type NotificationParamsOf,
  type ParamsOf,
  type ResultOf,
  type RpcId,
} from '@synaplug/protocol';
import { PackageError, verifyPackage, type TrustPolicy, type PackagePreview } from './inspect.js';
import { launch } from './launch.js';

export { inspectPackage, PackageError, type TrustPolicy, type PackagePreview } from './inspect.js';

export interface HostOptions extends TrustPolicy {
  version: string;
  locale?: string;
  settings?: Record<string, unknown>;
  /** Only pass connections that this process may access together. */
  connections: readonly ConnectionView[];
  approve(preview: PackagePreview): boolean | Promise<boolean>;
  secrets?: {
    get(pluginId: string, connectionId: string, field: string): Promise<string | null>;
    set?(
      pluginId: string,
      connectionId: string,
      field: string,
      value: string | null,
    ): Promise<void>;
  };
  /** Only lifecycle codes from the host are forwarded. */
  diagnostic?(
    event: 'started' | 'exit' | 'protocol_error' | 'ping_timeout' | 'channel_error',
  ): void | Promise<void>;
  timings?: Partial<typeof defaults>;
}

const defaults = {
  initializeTimeoutMs: 15000,
  pingEveryMs: 15000,
  pingTimeoutMs: 5000,
  shutdownGraceMs: 2000,
};
const methods = [
  'ai.listModels',
  'ai.testConnection',
  'ai.probeModel',
  'ai.chat',
  'ai.chatWithEffort',
] as const satisfies readonly CoreRequestMethod[];
type Method = (typeof methods)[number];

export interface CallOptions {
  signal?: AbortSignal;
  /** The host awaits handlers in receive order. A failure cancels the request. */
  onDelta?(delta: DeltaParams): void | Promise<void>;
  onProgress?(progress: NotificationParamsOf<'$/progress'>): void | Promise<void>;
}

export interface Session {
  readonly initialized: InitializeResult;
  readonly closed: Promise<void>;
  call<M extends Method>(
    method: M,
    params: ParamsOf<M>,
    options?: CallOptions,
  ): Promise<ResultOf<M>>;
  stop(): Promise<void>;
}

/** Open one session. The application decides when to replace or restart it. */
export async function openConnector(bytes: Buffer, options: HostOptions): Promise<Session> {
  const { files, preview, families } = verifyPackage(bytes, options);
  const { manifest } = preview;
  const { secrets, diagnostic } = options;
  const product = { id: options.product.id, api: options.product.api, version: options.version };
  const locale = options.locale ?? 'en';
  const settings = structuredClone(options.settings ?? {});
  const lifecycle = new AbortController();
  if (!families.some((f) => f.family === 'ai.chat' && f.version === 1))
    throw new PackageError('incompatible_family');
  const connections = structuredClone(options.connections);
  const ids = new Set(connections.map((c) => c.id));
  if (ids.size !== connections.length) throw new PackageError('duplicate_connection');
  const fields = new Set(
    manifest.connection.fields.filter((f) => f.type === 'secret').map((f) => f.id),
  );
  if (
    Object.keys(settings).some((k) => fields.has(k)) ||
    connections.some((c) => Object.keys(c.settings).some((k) => fields.has(k)))
  )
    throw new PackageError('secret_in_settings');
  const timings = { ...defaults, ...options.timings };
  if (Object.values(timings).some((n) => !Number.isSafeInteger(n) || n <= 0 || n > 2147483647))
    throw new RangeError('Invalid host timings');
  if (needsConsent(manifest.permissions) || manifest.permissions.oauth)
    throw new PackageError('unsupported_permissions');
  if ((await options.approve(structuredClone(preview))) !== true)
    throw new PackageError('permission_refused');
  const { child, kill, closed } = launch(
    files,
    manifest.entry.main,
    locale,
    manifest.permissions.network.length > 0,
  );
  let heartbeat: NodeJS.Timeout | undefined;
  let stopping: Promise<void> | undefined;
  function report(event: Parameters<NonNullable<HostOptions['diagnostic']>>[0]) {
    try {
      void Promise.resolve(diagnostic?.(event)).catch(() => undefined);
    } catch {
      // Observers cannot interrupt process cleanup.
    }
  }
  const peer: RpcPeer = new RpcPeer({
    send(message) {
      if (!child.connected) throw new Error('Channel closed');
      child.send(message as never);
    },
    accepts: { requests: PLUGIN_REQUESTS, notifications: PLUGIN_NOTIFICATIONS },
    newAbortController: () => new AbortController(),
    onProtocolError: () => terminate('protocol_error'),
  });
  function terminate(
    reason: 'channel_error' | 'exit' | 'protocol_error' | 'ping_timeout' | 'stopped',
  ) {
    if (peer.isClosed) return;
    clearTimeout(heartbeat);
    peer.close(reason);
    lifecycle.abort();
    if (reason !== 'exit') kill();
    if (reason !== 'stopped') report(reason);
  }
  child.once('exit', () => terminate('exit'));
  child.on('error', () => terminate('channel_error'));
  child.once('disconnect', () => terminate('channel_error'));
  child.on('message', (message) => peer.receive(message));

  function refuse(): never {
    throw new RpcCallError({ code: RPC_ERRORS.HOST_REFUSED, message: 'Secret access refused' });
  }
  peer.handle('host.secrets.get', async ({ connectionId, field }) => {
    if (stopping || !ids.has(connectionId) || !fields.has(field) || !secrets) return refuse();
    try {
      return { value: await secrets.get(manifest.id, connectionId, field) };
    } catch {
      return refuse();
    }
  });
  peer.handle('host.secrets.set', async ({ connectionId, field, value }) => {
    if (stopping || !ids.has(connectionId) || !fields.has(field) || !secrets?.set) return refuse();
    try {
      await secrets.set(manifest.id, connectionId, field, value);
      return null;
    } catch {
      return refuse();
    }
  });
  peer.handle('host.oauth.authorize', () => {
    throw new RpcCallError({ code: RPC_ERRORS.NOT_IMPLEMENTED, message: 'OAuth is unavailable' });
  });

  // The last model list of each connection in this session: the only levels the host sends.
  // A copy, so that what the application does with the result cannot widen it.
  const listed = new Map<string, ResultOf<'ai.listModels'>>();
  function requireListedEffort({ connectionId, model, request }: ParamsOf<'ai.chatWithEffort'>) {
    if (initialized.extendedReasoningEffort !== true)
      throw new PackageError('effort_not_supported');
    const entry = listed.get(connectionId)?.models.find((m) => m.id === model);
    if (!entry || !effortLevelsOf(entry).includes(request.reasoningEffort))
      throw new PackageError('effort_not_listed');
  }

  const listeners = new Map<RpcId, CallOptions>();
  peer.on('ai.delta', (delta) => listeners.get(delta.id)?.onDelta?.(delta));
  peer.on('$/progress', (progress) => listeners.get(progress.id)?.onProgress?.(progress));

  async function ping() {
    try {
      await peer.request('$/ping', undefined, AbortSignal.timeout(timings.pingTimeoutMs));
      if (!peer.isClosed && !stopping) heartbeat = setTimeout(ping, timings.pingEveryMs);
    } catch {
      if (!stopping) terminate('ping_timeout');
    }
  }

  let initialized: InitializeResult;
  try {
    initialized = await peer.request(
      'initialize',
      {
        protocol: SYNAPLUG_PROTOCOL,
        protocolVersion: SYNAPLUG_PROTOCOL_API,
        product,
        locale,
        families: ['ai.chat'],
        settings,
        connections: [...connections],
      },
      AbortSignal.timeout(timings.initializeTimeoutMs),
    );
    if (!initialized.sandbox.permission) throw new PackageError('permission_inactive');
    if (
      initialized.families.length !== 1 ||
      initialized.families[0].family !== 'ai.chat' ||
      initialized.families[0].version !== 1
    )
      throw new PackageError('incompatible_family');
    if (peer.isClosed) throw new Error('Connector closed during initialization');
  } catch (error) {
    terminate('stopped');
    await closed;
    throw error;
  }
  heartbeat = setTimeout(ping, timings.pingEveryMs);
  report('started');

  async function call<M extends Method>(
    method: M,
    params: ParamsOf<M>,
    handlers: CallOptions = {},
  ): Promise<ResultOf<M>> {
    if (stopping || peer.isClosed) throw new Error('Connector closed');
    if (!methods.includes(method)) throw new PackageError('unsupported_method');
    const draft = method === 'ai.testConnection' && 'draft' in params ? params.draft : undefined;
    if (draft) {
      if (Object.keys(draft.secrets).some((key) => !fields.has(key)))
        throw new PackageError('unknown_secret');
      if (Object.keys(draft.settings).some((key) => fields.has(key)))
        throw new PackageError('secret_in_settings');
    } else if (!ids.has(params.connectionId)) throw new PackageError('unknown_connection');
    if (method === 'ai.chatWithEffort')
      requireListedEffort(params as ParamsOf<'ai.chatWithEffort'>);
    const streams = method === 'ai.chat' || method === 'ai.chatWithEffort';
    const controller = new AbortController();
    const signal = AbortSignal.any([
      controller.signal,
      lifecycle.signal,
      ...(handlers.signal ? [handlers.signal] : []),
    ]);
    let queuedChars = 0;
    let callId: RpcId | undefined;
    let queued = 0;
    let pending = Promise.resolve();
    function enqueue(chars: number, run: () => void | Promise<void>) {
      if (signal.aborted) return;
      queuedChars += chars;
      if (++queued > 256 || queuedChars > PROTOCOL_LIMITS.textChars) {
        controller.abort(new Error('Stream queue full'));
        return;
      }
      pending = pending
        .then(async () => {
          if (!signal.aborted) await run();
        })
        .catch((error) => controller.abort(error))
        .finally(() => {
          queued--;
          queuedChars -= chars;
        });
    }
    try {
      const result = await peer.request(method, params, signal, (id) => {
        callId = id;
        listeners.set(id, {
          onDelta: (d) => {
            if (streams && handlers.onDelta) enqueue(d.text.length, () => handlers.onDelta?.(d));
          },
          onProgress: (p) => {
            if (handlers.onProgress)
              enqueue(p.message?.length ?? 0, () => handlers.onProgress?.(p));
          },
        });
      });
      if (callId !== undefined) listeners.delete(callId);
      // A slow consumer must not prevent cancellation after the RPC result.
      if (!signal.aborted)
        await new Promise<void>((resolve) => {
          const aborted = () => resolve();
          signal.addEventListener('abort', aborted, { once: true });
          void pending.then(() => {
            signal.removeEventListener('abort', aborted);
            resolve();
          });
        });
      if (handlers.signal?.aborted || lifecycle.signal.aborted)
        throw new RpcCallError({ code: RPC_ERRORS.REQUEST_CANCELLED, message: 'cancelled' });
      controller.signal.throwIfAborted();
      if (method === 'ai.chatWithEffort') {
        // Only the connector may tell another level, by failing: a result never does.
        const { reportedReasoningEffort } = result as ResultOf<'ai.chatWithEffort'>;
        const { reasoningEffort } = (params as ParamsOf<'ai.chatWithEffort'>).request;
        if (reportedReasoningEffort !== undefined && reportedReasoningEffort !== reasoningEffort)
          throw new PackageError('effort_mismatch');
      }
      if (method === 'ai.listModels')
        listed.set(params.connectionId, structuredClone(result as ResultOf<'ai.listModels'>));
      return result;
    } catch (error) {
      if (controller.signal.aborted) throw controller.signal.reason;
      controller.abort(error);
      throw error;
    } finally {
      if (callId !== undefined) listeners.delete(callId);
    }
  }
  async function shutdown() {
    lifecycle.abort();
    clearTimeout(heartbeat);
    if (!peer.isClosed) {
      try {
        await peer.request('shutdown', undefined, AbortSignal.timeout(timings.shutdownGraceMs));
      } catch {
        // A dead or unresponsive process still needs cleanup.
      }
      terminate('stopped');
    }
    await closed;
  }
  return { initialized, closed, call, stop: () => (stopping ??= shutdown()) };
}
