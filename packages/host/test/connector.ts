import { definePlugin, providerError, type AiChatFamily, type ModelEntry } from '@synaplug/sdk';
import { setTimeout as delay } from 'node:timers/promises';

const chat: AiChatFamily = {
  async listModels(ctx) {
    // The tests of the effort levels and of the evidence give their own models.
    if (ctx.settings.models) return { models: ctx.settings.models as ModelEntry[] };
    return {
      models: [
        {
          id: 'echo',
          displayName: 'Echo',
          origin: 'declared',
          sources: { contextWindow: 'default', maxOutput: 'detected', vision: 'declared' },
          extraSources: { text: 'declared' },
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
  async chat(ctx, { connectionId, model, request }, { emitDelta, signal }) {
    if (model === 'lookup') {
      const reply = request.messages.at(-1)?.content[0];
      if (reply?.type === 'tool_result') {
        if (reply.tool_use_id !== 'step-1')
          throw providerError('Unknown tool call', { kind: 'MODEL_NOT_FOUND' });
        return {
          content: [{ type: 'text', text: reply.is_error ? 'denied' : reply.content }],
          finishReason: 'stop',
        };
      }
      return {
        content: [{ type: 'tool_use', id: 'step-1', name: 'lookup', input: { term: 'demo' } }],
        finishReason: 'tool_use',
      };
    }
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
  // The answer is the level the connector received.
  async chatWithEffort(_ctx, { model, request }, { emitDelta, signal }) {
    emitDelta('plan', 'thinking');
    emitDelta('a');
    if (model === 'slow') await delay(60000, undefined, { signal });
    if (model === 'substituted')
      throw providerError('The provider applied another level', {
        kind: 'INVALID_REQUEST',
        providerCode: 'reasoning_effort_mismatch',
      });
    return {
      content: [{ type: 'text', text: request.reasoningEffort }],
      finishReason: 'stop',
      // A provider that reports the level it applied.
      ...(model === 'confirmed' && { reportedReasoningEffort: request.reasoningEffort }),
    };
  },
};

definePlugin({
  families: { 'ai.chat': chat },
  initialize(ctx) {
    // A connector that does not implement the method of protocol 1.2.
    if (ctx.settings.withoutEffort) delete chat.chatWithEffort;
  },
});
