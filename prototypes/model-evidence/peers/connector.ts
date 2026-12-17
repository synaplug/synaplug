/**
 * The test connector. It lists the entries of its settings as they are, right or wrong. The same
 * source is bundled with the published SDK and with the proposed one.
 *
 * Every inference is one HTTP request to the fake provider of the tests, so that they count
 * inferences outside the connector.
 */
import {
  definePlugin,
  type ChatCallTools,
  type ChatResult,
  type ListModelsResult,
  type PluginContext,
  type ProbeModelResult,
} from '@synaplug/sdk';

async function infer(
  ctx: PluginContext,
  method: string,
  model: string,
  effort: string | undefined,
  { signal }: ChatCallTools,
): Promise<ChatResult> {
  const response = await fetch(`${ctx.settings.provider}/inference`, {
    method: 'POST',
    body: JSON.stringify({ method, model, effort: effort ?? null }),
    signal,
  });
  await response.arrayBuffer();
  return { content: [{ type: 'text', text: 'ok' }], finishReason: 'stop' };
}

definePlugin({
  families: {
    'ai.chat': {
      async listModels(ctx) {
        return { models: ctx.settings.models as ListModelsResult['models'] };
      },
      async testConnection() {
        return { state: 'ok' };
      },
      async probeModel(ctx) {
        return ctx.settings.probe as ProbeModelResult;
      },
      chat: (ctx, { model, request }, tools) =>
        infer(ctx, 'ai.chat', model, request.reasoningEffort, tools),
      chatWithEffort: (ctx, { model, request }, tools) =>
        infer(ctx, 'ai.chatWithEffort', model, request.reasoningEffort, tools),
    },
  },
});
