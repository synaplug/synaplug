import { Buffer } from 'node:buffer';
import { createHash, verify, type KeyObject } from 'node:crypto';
import {
  readManifest,
  SYNAPLUG_PROTOCOL_API,
  publisherOf,
  permissionLevelOf,
  type ManifestProduct,
  type PermissionLevel,
  type SynaplugManifest,
} from '@synaplug/protocol';
import { z } from 'zod';
import { readZipBuffer } from './zipPackageReader.js';

export interface TrustPolicy {
  product: ManifestProduct;
  /** Restrict each public key to the publisher it represents. */
  keys: ReadonlyMap<string, { publisher: string; publicKey: KeyObject }>;
}

export interface PackagePreview {
  manifest: SynaplugManifest;
  keyId: string;
  permissionLevel: PermissionLevel;
  /** Node grants network access to all destinations at once. */
  network: 'denied' | 'unrestricted';
}

export class PackageError extends Error {
  constructor(readonly reason: string) {
    super('Connector refused: ' + reason);
    this.name = 'PackageError';
  }
}

const signatureSchema = z.strictObject({
  alg: z.literal('ed25519'),
  keyId: z.string().min(1).max(128),
  sig: z.string().regex(/^[A-Za-z0-9+/]{86}==$/),
});

function json(bytes: Buffer): unknown {
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new PackageError('invalid_json');
  }
}

/** Always verify again at launch. No path, callback or mutable buffer from a preview is trusted. */
export function inspectPackage(bytes: Buffer, policy: TrustPolicy): PackagePreview {
  return verifyPackage(bytes, policy).preview;
}

export function verifyPackage(bytes: Buffer, policy: TrustPolicy) {
  if (policy.product.protocol !== undefined && policy.product.protocol !== SYNAPLUG_PROTOCOL_API)
    throw new PackageError('unsupported_protocol');
  const archive = readZipBuffer(bytes);
  if (!archive.ok) throw new PackageError(archive.refusal.reason);
  const files = archive.files;
  const data = files.get('manifest.json');
  if (!data) throw new PackageError('no_manifest');
  const signature = files.get('signature.json');
  if (!signature) throw new PackageError('unsigned');
  const parsed = signatureSchema.safeParse(json(signature));
  if (!parsed.success) throw new PackageError('bad_signature');
  const { keyId, sig } = parsed.data;
  const signer = policy.keys.get(keyId);
  if (!signer) throw new PackageError('unknown_key');
  const key = signer.publicKey;
  if (!key || key.type !== 'public' || key.asymmetricKeyType !== 'ed25519')
    throw new PackageError('unknown_key');
  const raw = Buffer.from(sig, 'base64');
  if (raw.toString('base64') !== sig || !verify(null, data, key, raw))
    throw new PackageError('bad_signature');
  const verdict = readManifest(json(data), policy.product);
  if (!verdict.ok) throw new PackageError(verdict.refusal.reason);
  const { manifest, families } = verdict;
  if (signer.publisher !== manifest.publisher.id || publisherOf(manifest.id) !== signer.publisher)
    throw new PackageError('publisher_mismatch');
  files.delete('manifest.json');
  files.delete('signature.json');
  for (const file of manifest.files) {
    const content = files.get(file.path);
    if (!content) throw new PackageError('file_missing');
    if (
      content.length !== file.size ||
      createHash('sha256').update(content).digest('hex') !== file.sha256
    )
      throw new PackageError('file_mismatch');
  }
  if (files.size !== manifest.files.length) throw new PackageError('unlisted_file');
  const preview: PackagePreview = {
    manifest,
    keyId,
    permissionLevel: permissionLevelOf(manifest.permissions),
    network:
      manifest.permissions.network.length > 0 ||
      !process.allowedNodeEnvironmentFlags.has('--allow-net')
        ? 'unrestricted'
        : 'denied',
  };
  return { preview, files, families };
}
