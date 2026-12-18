/**
 * A connector without the SDK. It answers `initialize` and `ai.listModels` with what its settings
 * say, right or wrong, and refuses every other request after it reported it to the tests.
 */
import process from 'node:process';
import { setTimeout } from 'node:timers';

let settings;

process.on('message', async ({ id, method, params }) => {
  const reply = (body) => process.send({ jsonrpc: '2.0', id, ...body });
  switch (method) {
    case 'initialize':
      settings = params.settings;
      return reply({
        result: {
          families: [{ family: 'ai.chat', version: 1 }],
          sdkVersion: 'none',
          sandbox: { permission: true },
          ...settings.initialize,
        },
      });
    case '$/ping':
      return reply({ result: { ok: true } });
    case 'shutdown':
      reply({ result: null });
      return setTimeout(() => process.exit(0), 20);
    case 'ai.listModels':
      reply({ result: settings.list });
      // What the next calls list, when the test gives it.
      settings.list = settings.nextList ?? settings.list;
      return;
  }
  await globalThis.fetch(settings.provider + '/received', {
    method: 'POST',
    body: JSON.stringify({ method, model: params.model, effort: params.request.reasoningEffort }),
  });
  return reply({ error: { code: -32601, message: 'unknown method: ' + method } });
});
process.once('disconnect', () => process.exit(0));
