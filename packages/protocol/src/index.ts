/**
 * Synaplug connector protocol: JSON-RPC envelope and message schemas, the
 * reference peer, the reading of model evidence, the `synaplug/1` manifest,
 * permissions and pricing. A pure module: it depends on `zod` only and touches
 * no environment API.
 * Update feeds live in the separate `@synaplug/protocol/feed` entry point.
 */

export * from './jsonRpc.js';
export * from './protocol.js';
export * from './imageGeneration.js';
export * from './manifest.js';
export * from './mockup.js';
export * from './modelEvidence.js';
export * from './permissions.js';
export * from './pricing.js';
export * from './rpcPeer.js';
