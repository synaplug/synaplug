/**
 * How to read the evidence of a model entry (protocol 1.2, `modelEvidenceSchema`
 * in `protocol.ts`). The rules are those of proposal 0002, shared by the host and
 * the connector. These functions change no message.
 */

import type { EvidenceFeature, ModelEntry, ModelEvidence } from './protocol.js';

/**
 * Protocol 1.2: whether a feature can be used, from both layers of evidence.
 * One refusal gives `no`. `yes` needs both layers.
 */
export function evidenceSupport(
  { native, adapter }: ModelEvidence,
  feature: EvidenceFeature,
): 'yes' | 'no' | 'unknown' {
  const model = native[feature]?.value;
  if (model === false || adapter[feature] === false) return 'no';
  return model && adapter[feature] ? 'yes' : 'unknown';
}

/**
 * Protocol 1.2: the evidence with the findings of the host, such as the
 * `observed` verdicts of a probe. A finding replaces the fact about the model. A
 * success also affirms an adapter member that is missing, never one that is
 * `false`. The evidence received is not changed.
 */
export function evidenceWithFindings(
  { native, adapter }: ModelEvidence,
  findings: Partial<Record<EvidenceFeature, 'yes' | 'no' | 'unknown'>>,
  source: 'detected' | 'manual',
): ModelEvidence {
  const next = { native: { ...native }, adapter: { ...adapter } };
  for (const [key, verdict] of Object.entries(findings)) {
    if (verdict === 'unknown') continue;
    const feature = key as EvidenceFeature;
    next.native[feature] = { value: verdict === 'yes', source };
    if (verdict === 'yes') next.adapter[feature] ??= true;
  }
  return next;
}

/**
 * Protocol 1.2: a limit of the model, absent when unknown, and the ceiling to
 * apply: the smallest known value. A ceiling of the connector is never a fact
 * about the model.
 */
export function evidenceLimit(
  { native, adapter }: ModelEvidence,
  limit: 'contextWindow' | 'maxOutput',
): { model?: number; ceiling?: number } {
  const model = native[limit]?.value;
  const known = [model, adapter[limit]].filter((n) => n !== undefined);
  return {
    ...(model !== undefined && { model }),
    ...(known.length > 0 && { ceiling: Math.min(...known) }),
  };
}

/**
 * Protocol 1.2: the levels a host may send for a model. Evidence that effort is
 * not adjustable wins over `reasoningEffortLevels`.
 */
export function effortLevelsOf(entry: ModelEntry): readonly string[] {
  if (entry.evidence && evidenceSupport(entry.evidence, 'reasoningEffort') === 'no') return [];
  return entry.reasoningEffortLevels ?? [];
}

/**
 * Protocol 1.2: the entry with 1.1 `capabilities` that deny what its evidence
 * denies, so that an older host is never told more than a new one.
 *
 * A denied feature becomes `false` or `no`, and a limit above the ceiling of the
 * evidence becomes this ceiling. Nothing is ever allowed or raised. The origin
 * of such a value in `sources` is the one of the fact that gives it, or `default`
 * when it comes from the connector: the provider did not state it. An entry
 * without evidence is returned as it is.
 */
export function entryWithinEvidence(entry: ModelEntry): ModelEntry {
  const { evidence } = entry;
  if (!evidence) return entry;
  const capabilities = { ...entry.capabilities };
  const sources = { ...entry.sources };
  const denied = (feature: EvidenceFeature) => evidenceSupport(evidence, feature) === 'no';
  for (const feature of ['vision', 'reasoning', 'promptCache', 'streaming'] as const)
    if (denied(feature)) capabilities[feature] = false;
  for (const feature of ['tools', 'forcedToolChoice'] as const)
    if (denied(feature)) capabilities[feature] = 'no';
  // Written out: its absence means yes for a model that reasons.
  if (denied('reasoningEffort')) capabilities.reasoningEffort = false;
  for (const feature of ['vision', 'tools', 'forcedToolChoice', 'reasoning'] as const) {
    const fact = evidence.native[feature];
    if (denied(feature)) sources[feature] = fact?.value === false ? fact.source : 'default';
  }
  for (const limit of ['contextWindow', 'maxOutput'] as const) {
    const { ceiling } = evidenceLimit(evidence, limit);
    if (ceiling === undefined || capabilities[limit] <= ceiling) continue;
    const fact = evidence.native[limit];
    capabilities[limit] = ceiling;
    sources[limit] = fact?.value === ceiling ? fact.source : 'default';
  }
  return { ...entry, capabilities, ...(Object.keys(sources).length > 0 && { sources }) };
}
