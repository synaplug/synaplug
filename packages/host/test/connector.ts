import { definePlugin, providerError } from '@synaplug/sdk';
import { setTimeout as delay } from 'node:timers/promises';

definePlugin({
  families: {
    'ai.chat': {
      async listModels() {
        return {
          models: [
            {
              id: 'echo',
              displayName: 'Echo',
              origin: 'declared',
              capabilities: {
                contextWindow: 8192,
                maxOutput: 8192,
                vision: false,
                tools: 'no',
                forcedToolChoice: 'no',
                reasoning: false,
                promptCache: false,
                streaming: true,
              },
            },
          ],
        };
      },
      async testConnection() {
        return { state: 'ok' };
      },
      async chat(ctx, { connectionId, model }, { emitDelta, signal }) {
        if (model === 'missing') throw providerError('Unknown model', { kind: 'MODEL_NOT_FOUND' });
        if (model === 'exit') process.exit(1);
        if (model === 'stalled') await delay(60000, undefined, { signal });
        if (model === 'blocked') Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5000);
        if (model === 'network') {
          const url = ctx.settings.url;
          if (typeof url !== 'string') throw new Error('URL missing');
          await fetch(url, { signal });
        }
        if (model === 'secret' || model === 'outside' || model === 'other-field') {
          await ctx.secrets.get(
            model === 'outside' ? 'another' : connectionId,
            model === 'other-field' ? 'other' : 'token',
          );
        }
        if (model === 'write') await ctx.secrets.set(connectionId, 'token', null);
        if (model === 'large') {
          for (let i = 0; i < 5; i++) emitDelta('a'.repeat(1048576));
        }
        if (model === 'overflow') {
          for (let i = 0; i < 300; i++) emitDelta('more');
        }
        emitDelta('a');
        if (model === 'slow') await delay(60000, undefined, { signal });
        emitDelta('b');
        return {
          content: [{ type: 'text', text: 'ab' }],
          finishReason: 'stop',
          usage: { inputTokens: 10, outputTokens: 5, priceUsd: 0.012 },
        };
      },
    },
  },
});
