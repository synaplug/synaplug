/**
 * The test connector. The same source is bundled with the published SDK, which ignores
 * `chatWithEffort` and the advertised levels, and with the proposed one.
 *
 * Every inference is one HTTP request to the fake provider of the tests, so that they count
 * inferences outside the connector. Its settings say which levels each model lists.
 */
import { setTimeout as delay } from 'node:timers/promises';
import {
  definePlugin,
  providerError,
  type AiChatFamily,
  type ChatCallTools,
  type ChatResult,
  type PluginContext,
} from '@synaplug/sdk';

/** By connection, then model. `null`: the model gives no list. */
export type Levels = Record<string, Record<string, string[] | null>>;

async function infer(
  ctx: PluginContext,
  method: string,
  model: string,
  effort: string | undefined,
  { emitDelta, signal }: ChatCallTools,
): Promise<ChatResult> {
  const response = await fetch(`${ctx.settings.provider}/inference`, {
    method: 'POST',
    body: JSON.stringify({ method, model, effort: effort ?? null }),
    signal,
  });
  await response.arrayBuffer();
  if (model === 'refused') throw providerError('Level refused', { kind: 'INVALID_REQUEST' });
  emitDelta('plan', 'thinking');
  emitDelta('a');
  if (model === 'slow') await delay(60_000, undefined, { signal });
  if (model === 'flood') for (let i = 0; i < 300; i++) emitDelta('more');
  emitDelta('b');
  return {
    content: [{ type: 'text', text: 'ab' }],
    finishReason: 'stop',
    usage: { inputTokens: 10, outputTokens: 5, reasoningTokens: 3 },
  };
}

const chat: AiChatFamily = {
  async listModels(ctx, { connectionId }) {
    // The levels of a connection replace those of the session, as after a change of account.
    const own = ctx.connection(connectionId)?.settings.levels;
    const models =
      typeof own === 'string'
        ? (JSON.parse(own) as Levels[string])
        : ((ctx.settings.levels as Levels)[connectionId] ?? {});
    return {
      models: Object.entries(models).map(([id, levels]) => ({
        id,
        displayName: id,
        origin: 'declared',
        capabilities: {
          contextWindow: 8192,
          maxOutput: 8192,
          vision: false,
          tools: 'no',
          forcedToolChoice: 'no',
          reasoning: true,
          promptCache: false,
          streaming: true,
          reasoningEffort: true,
        },
        ...(levels && { reasoningEffortLevels: levels }),
      })),
    };
  },
  async testConnection() {
    return { state: 'ok' };
  },
  chat: (ctx, { model, request }, tools) =>
    infer(ctx, 'ai.chat', model, request.reasoningEffort, tools),
  chatWithEffort: (ctx, { model, request }, tools) =>
    infer(ctx, 'ai.chatWithEffort', model, request.reasoningEffort, tools),
};

definePlugin({
  families: { 'ai.chat': chat },
  initialize(ctx) {
    // A connector built with the proposed SDK that does not implement the method.
    if (ctx.settings.withoutEffort) delete chat.chatWithEffort;
  },
});
