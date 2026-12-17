/** The models the tests list. Neutral values: they describe no real model. */
import type { ModelEntry, ModelEvidence } from '../dist/next/packages/protocol/dist/index.js';

/** What a connector that knows nothing gives to a 1.1 host: the safe value of each field. */
const projection: ModelEntry['capabilities'] = {
  contextWindow: 8192,
  maxOutput: 1024,
  vision: false,
  tools: 'unknown',
  forcedToolChoice: 'unknown',
  reasoning: false,
  promptCache: false,
  streaming: true,
};
const estimated = { contextWindow: 'default', maxOutput: 'default' } as const;

export const entry = (
  id: string,
  evidence?: ModelEvidence,
  more: Partial<ModelEntry> = {},
): ModelEntry => ({
  id,
  displayName: id,
  origin: 'declared',
  capabilities: projection,
  ...more,
  ...(evidence && { evidence }),
});

export const models: ModelEntry[] = [
  // A 1.1 connector, or one that has nothing to add.
  entry('plain'),
  // The case of the proposal: a catalogue gives image input and no limit, the adapter is text only.
  entry(
    'image-input',
    { native: { vision: { value: true, source: 'declared' } }, adapter: { vision: false } },
    { sources: { ...estimated, vision: 'default' } },
  ),
  // Nothing is known. This is not the same as no evidence.
  entry('unknown', { native: {}, adapter: {} }, { sources: estimated }),
  // An explicit negative of the model, seen by a probe.
  entry(
    'no-tools',
    { native: { tools: { value: false, source: 'detected' } }, adapter: { tools: true } },
    { capabilities: { ...projection, tools: 'no' }, sources: { ...estimated, tools: 'detected' } },
  ),
  // A model that reasons, with a fixed effort. In 1.1 an absent `reasoningEffort` would mean yes.
  entry(
    'fixed-effort',
    {
      native: {
        reasoning: { value: true, source: 'declared' },
        reasoningEffort: { value: false, source: 'declared' },
      },
      adapter: { reasoning: true },
    },
    {
      capabilities: { ...projection, reasoning: true, reasoningEffort: false },
      sources: estimated,
    },
  ),
  // Every member, with every origin. The 1.1 fields deny what the evidence denies.
  entry(
    'complete',
    {
      native: {
        contextWindow: { value: Number.MAX_SAFE_INTEGER, source: 'declared' },
        maxOutput: { value: 1, source: 'manual' },
        vision: { value: true, source: 'declared' },
        tools: { value: true, source: 'detected' },
        forcedToolChoice: { value: false, source: 'detected' },
        reasoning: { value: true, source: 'manual' },
        reasoningEffort: { value: true, source: 'declared' },
        temperature: { value: false, source: 'declared' },
        promptCache: { value: true, source: 'declared' },
        streaming: { value: true, source: 'declared' },
      },
      adapter: {
        contextWindow: 32_000,
        maxOutput: 4096,
        vision: true,
        tools: true,
        forcedToolChoice: false,
        reasoning: true,
        reasoningEffort: true,
        temperature: false,
        promptCache: false,
        streaming: true,
      },
    },
    { capabilities: { ...projection, maxOutput: 1, forcedToolChoice: 'no' } },
  ),
];

/** The same entry as a peer that predates the proposal gives it. */
export function legacy(model: ModelEntry): ModelEntry {
  const entry = { ...model };
  delete entry.evidence;
  delete entry.reasoningEffortLevels;
  return entry;
}
