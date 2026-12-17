import {
  deltaParamsSchema,
  hostLogParamsSchema,
  listModelsResultSchema,
  providerErrorDataSchema,
  CORE_NOTIFICATIONS,
  CORE_REQUESTS,
  RPC_ERRORS,
  RpcCallError,
  RpcPeer,
  effortLevelsOf,
  entryWithinEvidence,
  type ChatParams,
  type ChatResult,
  type ChatWithEffortParams,
  type ChatWithEffortResult,
  type ConnectionDraft,
  type ConnectionView,
  type EditImageParams,
  type GenerateImageParams,
  type GenerateImageResult,
  type HostLogParams,
  type InitializeParams,
  type ListModelsResult,
  type MockupApplyDesignSystemParams,
  type MockupEditParams,
  type MockupExtensionParams,
  type MockupExtensionResult,
  type MockupGenerateParams,
  type MockupImportImageParams,
  type MockupImportImageResult,
  type MockupOpenTurnParams,
  type MockupOpenTurnResult,
  type MockupTestConnectionResult,
  type MockupNewRemoteProjectParams,
  type MockupOutcome,
  type MockupRecoverParams,
  type MockupRecoverResult,
  type MockupRefResult,
  type ProbeModelResult,
  type ProviderErrorData,
  type RpcId,
  type TestConnectionResult,
} from '@synaplug/protocol';
import { installNetGuard } from './netGuard.js';
import { connectWire, permissionActive, type PluginWire } from './runtime.js';

export const SDK_VERSION = '0.4.0';

export * from '@synaplug/protocol';
export type { PluginWire } from './runtime.js';

/** Connection metadata and host services for this connector. Read secrets only on demand. */
export interface PluginContext {
  readonly product: InitializeParams['product'];

  readonly protocolVersion: string;
  readonly locale: string;
  readonly settings: Readonly<Record<string, unknown>>;

  readonly dataDir: string | null;
  connections(): readonly ConnectionView[];
  connection(connectionId: string): ConnectionView | undefined;
  secrets: {
    get(connectionId: string, field: string): Promise<string | null>;
    set(connectionId: string, field: string, value: string | null): Promise<void>;
  };
  log(
    level: HostLogParams['level'],
    code: string,
    message?: string,
    fields?: HostLogParams['fields'],
  ): void;
}

export interface ChatCallTools {
  signal: AbortSignal;
  emitDelta(text: string, type?: 'delta' | 'thinking'): void;
}

export interface AiChatFamily {
  /**
   * List the models of a connection. When an entry has `evidence`, the SDK lowers its
   * `capabilities` to what the evidence allows. A malformed entry fails the whole list, with
   * an error that names the model.
   */
  listModels(
    ctx: PluginContext,
    params: { connectionId: string },
    signal: AbortSignal,
  ): Promise<ListModelsResult>;

  testConnection(
    ctx: PluginContext,
    params: { connectionId: string; draft?: ConnectionDraft },
    signal: AbortSignal,
  ): Promise<TestConnectionResult>;
  probeModel?(
    ctx: PluginContext,
    params: { connectionId: string; model: string },
    signal: AbortSignal,
  ): Promise<ProbeModelResult>;
  chat(ctx: PluginContext, params: ChatParams, tools: ChatCallTools): Promise<ChatResult>;

  /**
   * Run a turn with exactly `params.request.reasoningEffort`, or fail. The SDK
   * advertises the method when this member exists, and calls it only with a
   * level that `listModels` gives for the model.
   *
   * When the provider reports the level it applied, return it in `reportedReasoningEffort`,
   * never a level taken from the request. When it differs from the request, the SDK fails
   * the call with {@link providerError}, `kind` `INVALID_REQUEST` and `providerCode`
   * `reasoning_effort_mismatch`. Fail the same way as soon as you know, even after fragments.
   */
  chatWithEffort?(
    ctx: PluginContext,
    params: ChatWithEffortParams,
    tools: ChatCallTools,
  ): Promise<ChatWithEffortResult>;

  generateImage?(
    ctx: PluginContext,
    params: GenerateImageParams,
    tools: ImageCallTools,
  ): Promise<GenerateImageResult>;

  editImage?(
    ctx: PluginContext,
    params: EditImageParams,
    tools: ImageCallTools,
  ): Promise<GenerateImageResult>;
}

export interface ImageCallTools {
  signal: AbortSignal;
  progress(message?: string, fraction?: number): void;
}

export interface MockupCallTools {
  signal: AbortSignal;

  progress(message?: string, fraction?: number): void;
}

export interface DesignMockupFamily {
  generate(
    ctx: PluginContext,
    params: MockupGenerateParams,
    tools: MockupCallTools,
  ): Promise<MockupOutcome>;
  edit?(
    ctx: PluginContext,
    params: MockupEditParams,
    tools: MockupCallTools,
  ): Promise<MockupOutcome>;
  applyDesignSystem?(
    ctx: PluginContext,
    params: MockupApplyDesignSystemParams,
    tools: MockupCallTools,
  ): Promise<MockupRefResult>;
  newRemoteProject?(
    ctx: PluginContext,
    params: MockupNewRemoteProjectParams,
    tools: MockupCallTools,
  ): Promise<MockupRefResult>;
  recover?(
    ctx: PluginContext,
    params: MockupRecoverParams,
    tools: MockupCallTools,
  ): Promise<MockupRecoverResult>;

  openTurn?(
    ctx: PluginContext,
    params: MockupOpenTurnParams,
    tools: MockupCallTools,
  ): Promise<MockupOpenTurnResult>;

  importImage?(
    ctx: PluginContext,
    params: MockupImportImageParams,
    tools: MockupCallTools,
  ): Promise<MockupImportImageResult>;

  testConnection?(
    ctx: PluginContext,
    params: { connectionId: string },
    tools: MockupCallTools,
  ): Promise<MockupTestConnectionResult>;

  extension?(
    ctx: PluginContext,
    params: MockupExtensionParams,
    tools: MockupCallTools,
  ): Promise<MockupExtensionResult>;
}

export interface PluginDefinition {
  families: { 'ai.chat'?: AiChatFamily; 'design.mockup'?: DesignMockupFamily };
  initialize?(ctx: PluginContext): Promise<void> | void;
  onConnectionsChanged?(ctx: PluginContext): void;
  shutdown?(ctx: PluginContext): Promise<void> | void;
}

export function providerError(message: string, data: ProviderErrorData): RpcCallError {
  return new RpcCallError({
    code: RPC_ERRORS.PROVIDER_ERROR,
    message: message.slice(0, 4096),
    data: providerErrorDataSchema.parse(data),
  });
}

/** Where a model list breaks its schema: the model and the member, never the value. */
function describeListFault(given: ListModelsResult, path: readonly PropertyKey[]): string {
  const index = path[0] === 'models' ? path[1] : undefined;
  const id: unknown = typeof index === 'number' ? given.models[index]?.id : undefined;
  const model = typeof id === 'string' ? ` (model ${JSON.stringify(id.slice(0, 256))})` : '';
  return `invalid model list at ${path.map(String).join('.') || 'its root'}${model}`;
}

export interface DefinedPlugin {
  ready: Promise<void>;
}

/** By default the SDK uses process IPC and exits when the host disconnects. */
export interface DefineOptions {
  wire?: PluginWire;

  exit?: (code: number) => void;

  dataDir?: string;
}

export function hostVariable(
  name: 'DIR' | 'DATA_DIR' | 'LOCALE' | 'NET_GUARD',
): string | undefined {
  return process.env[`SYNAPLUG_${name}`];
}

/** Register one connector per channel. Await ready to know when handlers are installed. */
export function definePlugin(
  definition: PluginDefinition,
  options: DefineOptions = {},
): DefinedPlugin {
  const exit = options.exit ?? ((code: number) => process.exit(code));
  const ready = (options.wire ? Promise.resolve(options.wire) : connectWire()).then((wire) =>
    serve(definition, wire, exit, options.dataDir),
  );
  ready.catch(() => exit(70));
  return { ready };
}

function serve(
  definition: PluginDefinition,
  wire: PluginWire,
  exit: (code: number) => void,
  dataDirOption?: string,
): void {
  let init: InitializeParams | null = null;
  let connections: ConnectionView[] = [];
  // The last model list of each connection, to check an explicit effort before any inference.
  let listed = new Map<string, ListModelsResult>();

  if (hostVariable('NET_GUARD') === 'loopback') {
    installNetGuard(globalThis as { fetch?: typeof fetch }, (entry) =>
      peer.notify('host.netlog', entry),
    );
  }
  const peer = new RpcPeer({
    send: (message) => wire.send(message),
    accepts: { requests: CORE_REQUESTS, notifications: CORE_NOTIFICATIONS },
    newAbortController: () => new AbortController(),
    onProtocolError: () => {
      peer.close('Invalid host message');
      exit(70);
    },
  });

  const context: PluginContext = {
    get product() {
      return requireInit().product;
    },
    get protocolVersion() {
      return requireInit().protocolVersion ?? '1.0.0';
    },
    get locale() {
      return requireInit().locale;
    },
    get settings() {
      return requireInit().settings;
    },
    get dataDir() {
      const dir = dataDirOption ?? hostVariable('DATA_DIR');
      return typeof dir === 'string' && dir !== '' ? dir : null;
    },
    connections: () => connections,
    connection: (id) => connections.find((c) => c.id === id),
    secrets: {
      get: async (connectionId, field) =>
        (await peer.request('host.secrets.get', { connectionId, field })).value,
      set: async (connectionId, field, value) => {
        await peer.request('host.secrets.set', { connectionId, field, value });
      },
    },
    log: (level, code, message, fields) => {
      const result = hostLogParamsSchema.safeParse({
        level,
        code,
        ...(message !== undefined && { message: message.slice(0, 4_096) }),
        ...(fields !== undefined && { fields }),
      });
      if (result.success) peer.notify('host.log', result.data);
    },
  };

  function requireInit(): InitializeParams {
    if (!init) throw new Error('Connector has not initialized');
    return init;
  }

  function family(): AiChatFamily {
    const chat = definition.families['ai.chat'];
    if (!chat)
      throw new RpcCallError({
        code: RPC_ERRORS.METHOD_NOT_FOUND,
        message: 'Unsupported family ai.chat',
      });
    return chat;
  }

  peer.handle('initialize', async (params) => {
    init = params;
    connections = params.connections;
    await definition.initialize?.(context);
    const families = [];
    if (definition.families['ai.chat'] && params.families.includes('ai.chat'))
      families.push({ family: 'ai.chat', version: 1 });
    if (definition.families['design.mockup'] && params.families.includes('design.mockup')) {
      families.push({ family: 'design.mockup', version: 1 });
    }
    return {
      families,
      sdkVersion: SDK_VERSION,
      sandbox: { permission: permissionActive() },
      ...(definition.families['ai.chat']?.chatWithEffort &&
        params.families.includes('ai.chat') && { extendedReasoningEffort: true }),
    };
  });
  peer.on('connections.changed', ({ connections: next }) => {
    connections = next;
    listed = new Map();
    definition.onConnectionsChanged?.(context);
  });
  peer.handle('$/ping', () => ({ ok: true as const }));
  peer.handle('shutdown', async () => {
    try {
      await definition.shutdown?.(context);
    } finally {
      setTimeout(() => exit(0), 20).unref?.();
    }
    return null;
  });
  async function listModels(connectionId: string, signal: AbortSignal): Promise<ListModelsResult> {
    // Kept from before the wait: a list asked for before a change is already stale.
    const lists = listed;
    const given = await family().listModels(context, { connectionId }, signal);
    const parsed = listModelsResultSchema.safeParse(given);
    if (!parsed.success)
      throw new RpcCallError({
        code: RPC_ERRORS.INTERNAL_ERROR,
        message: describeListFault(given, parsed.error.issues[0]?.path ?? []),
      });
    const result = { models: parsed.data.models.map(entryWithinEvidence) };
    lists.set(connectionId, result);
    return result;
  }
  peer.handle('ai.listModels', (params, { signal }) => listModels(params.connectionId, signal));
  peer.handle('ai.testConnection', (params, { signal }) =>
    family().testConnection(context, params, signal),
  );
  peer.handle('ai.probeModel', (params, { signal }) => {
    const chat = family();
    if (!chat.probeModel)
      throw new RpcCallError({
        code: RPC_ERRORS.METHOD_NOT_FOUND,
        message: 'ai.probeModel is not implemented',
      });
    return chat.probeModel(context, params, signal);
  });
  peer.handle('ai.generateImage', (params, { signal, id }) => {
    const chat = family();
    if (!chat.generateImage)
      throw new RpcCallError({
        code: RPC_ERRORS.METHOD_NOT_FOUND,
        message: 'ai.generateImage is not implemented',
      });
    return chat.generateImage(context, params, progressTools(signal, id));
  });
  peer.handle('ai.editImage', (params, { signal, id }) => {
    const chat = family();
    if (!chat.editImage)
      throw new RpcCallError({
        code: RPC_ERRORS.METHOD_NOT_FOUND,
        message: 'ai.editImage is not implemented',
      });
    return chat.editImage(context, params, progressTools(signal, id));
  });
  const chatTools = (signal: AbortSignal, id: RpcId): ChatCallTools => ({
    signal,
    emitDelta: (text, type = 'delta') => {
      if (!text.length || signal.aborted) return;
      const part = deltaParamsSchema.safeParse({ id, type, text });
      if (!part.success)
        throw new RpcCallError({
          code: RPC_ERRORS.INVALID_PARAMS,
          message: 'Invalid stream fragment',
        });
      peer.notify('ai.delta', part.data);
    },
  });
  peer.handle('ai.chat', (params, { signal, id }) =>
    family().chat(context, params, chatTools(signal, id)),
  );
  peer.handle('ai.chatWithEffort', async (params, { signal, id }) => {
    const chat = family();
    if (!chat.chatWithEffort)
      throw new RpcCallError({
        code: RPC_ERRORS.METHOD_NOT_FOUND,
        message: 'ai.chatWithEffort is not implemented',
      });
    const { connectionId, model, request } = params;
    const { models } = listed.get(connectionId) ?? (await listModels(connectionId, signal));
    const entry = models.find((m) => m.id === model);
    if (!entry || !effortLevelsOf(entry).includes(request.reasoningEffort))
      throw new RpcCallError({
        code: RPC_ERRORS.INVALID_PARAMS,
        message: 'Reasoning effort not listed for this model and connection',
      });
    const result = await chat.chatWithEffort(context, params, chatTools(signal, id));
    const reported = result?.reportedReasoningEffort;
    if (reported !== undefined && reported !== request.reasoningEffort)
      throw providerError('The provider applied another level', {
        kind: 'INVALID_REQUEST',
        providerCode: 'reasoning_effort_mismatch',
      });
    return result;
  });

  const mockupTools = (signal: AbortSignal, id: RpcId): MockupCallTools =>
    progressTools(signal, id);
  function progressTools(signal: AbortSignal, id: RpcId): MockupCallTools & ImageCallTools {
    return {
      signal,
      progress: (message, fraction) => {
        if (signal.aborted) return;
        peer.notify('$/progress', {
          id,
          ...(message !== undefined && { message: message.slice(0, 512) }),
          ...(fraction !== undefined &&
            Number.isFinite(fraction) && { fraction: Math.min(1, Math.max(0, fraction)) }),
        });
      },
    };
  }
  function mockupMethod<K extends keyof DesignMockupFamily>(
    name: K,
  ): NonNullable<DesignMockupFamily[K]> {
    const mockup = definition.families['design.mockup'];
    if (!mockup)
      throw new RpcCallError({
        code: RPC_ERRORS.METHOD_NOT_FOUND,
        message: 'Unsupported family design.mockup',
      });
    const method = mockup[name];
    if (!method)
      throw new RpcCallError({
        code: RPC_ERRORS.METHOD_NOT_FOUND,
        message: `mockup.${name} is not implemented`,
      });
    return method.bind(mockup) as NonNullable<DesignMockupFamily[K]>;
  }
  peer.handle('mockup.generate', (params, { signal, id }) =>
    mockupMethod('generate')(context, params, mockupTools(signal, id)),
  );
  peer.handle('mockup.edit', (params, { signal, id }) =>
    mockupMethod('edit')(context, params, mockupTools(signal, id)),
  );
  peer.handle('mockup.applyDesignSystem', (params, { signal, id }) =>
    mockupMethod('applyDesignSystem')(context, params, mockupTools(signal, id)),
  );
  peer.handle('mockup.newRemoteProject', (params, { signal, id }) =>
    mockupMethod('newRemoteProject')(context, params, mockupTools(signal, id)),
  );
  peer.handle('mockup.recover', (params, { signal, id }) =>
    mockupMethod('recover')(context, params, mockupTools(signal, id)),
  );
  peer.handle('mockup.openTurn', (params, { signal, id }) =>
    mockupMethod('openTurn')(context, params, mockupTools(signal, id)),
  );
  peer.handle('mockup.importImage', (params, { signal, id }) =>
    mockupMethod('importImage')(context, params, mockupTools(signal, id)),
  );
  peer.handle('mockup.testConnection', (params, { signal, id }) =>
    mockupMethod('testConnection')(context, params, mockupTools(signal, id)),
  );
  peer.handle('mockup.extension', (params, { signal, id }) =>
    mockupMethod('extension')(context, params, mockupTools(signal, id)),
  );
  wire.onMessage((message) => peer.receive(message));
}
