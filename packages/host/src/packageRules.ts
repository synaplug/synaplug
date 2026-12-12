export const PACKAGE_LIMITS = {
  maxEntries: 500,
  maxTotalBytes: 50 * 1024 * 1024,
  maxEntryBytes: 50 * 1024 * 1024,
  maxRatio: 100,
  ratioFloorBytes: 1024 * 1024,
  maxNameChars: 240,
} as const;

export interface PackageEntry {
  name: string;
  compressedSize: number;
  uncompressedSize: number;
  isDirectory: boolean;
  isSymlink: boolean;
}

export type PackageRefusal =
  | { reason: 'too_many_entries'; count: number }
  | { reason: 'too_large'; bytes: number }
  | { reason: 'unsafe_name'; name: string }
  | { reason: 'symlink'; name: string }
  | { reason: 'duplicate_name'; name: string }
  | { reason: 'compression_ratio'; name: string }
  | { reason: 'file_dir_collision'; name: string };

export type PackageVerdict =
  | { ok: true; files: Array<{ name: string; uncompressedSize: number }> }
  | { ok: false; refusal: PackageRefusal };

function hasControl(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code <= 0x1f || (code >= 0x7f && code <= 0x9f)) return true;
  }
  return false;
}

export function safeEntryName(raw: string): string | null {
  if (raw.length === 0 || raw.length > PACKAGE_LIMITS.maxNameChars) return null;
  if (raw.includes('\\') || hasControl(raw)) return null;
  if (raw.startsWith('/') || raw.includes(':')) return null;
  const name = raw.normalize('NFC').replace(/\/$/, '');
  const segments = name.split('/');
  if (
    segments.some(
      (s) =>
        s === '' ||
        s === '.' ||
        s === '..' ||
        /[. ]$/.test(s) ||
        /^(con|nul|prn|aux|com[1-9]|lpt[1-9])(\.|$)/i.test(s),
    )
  )
    return null;
  return name;
}

export function judgePackageEntries(entries: readonly PackageEntry[]): PackageVerdict {
  if (entries.length > PACKAGE_LIMITS.maxEntries) {
    return { ok: false, refusal: { reason: 'too_many_entries', count: entries.length } };
  }
  let total = 0;
  const seen = new Set<string>();
  const dirs = new Set<string>();
  const files: Array<{ name: string; uncompressedSize: number }> = [];
  for (const entry of entries) {
    const name = safeEntryName(entry.name);
    if (name === null) return { ok: false, refusal: { reason: 'unsafe_name', name: entry.name } };
    if (entry.isSymlink) return { ok: false, refusal: { reason: 'symlink', name } };
    const folded = name.toLowerCase();
    if (seen.has(folded)) return { ok: false, refusal: { reason: 'duplicate_name', name } };
    seen.add(folded);
    const parts = folded.split('/');
    for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/'));
    if (entry.isDirectory) {
      dirs.add(folded);
      continue;
    }
    total += entry.uncompressedSize;
    if (
      entry.uncompressedSize > PACKAGE_LIMITS.maxEntryBytes ||
      total > PACKAGE_LIMITS.maxTotalBytes
    ) {
      return { ok: false, refusal: { reason: 'too_large', bytes: total } };
    }
    if (
      entry.uncompressedSize > PACKAGE_LIMITS.ratioFloorBytes &&
      entry.uncompressedSize > PACKAGE_LIMITS.maxRatio * Math.max(1, entry.compressedSize)
    ) {
      return { ok: false, refusal: { reason: 'compression_ratio', name } };
    }
    files.push({ name, uncompressedSize: entry.uncompressedSize });
  }
  for (const file of files) {
    if (dirs.has(file.name.toLowerCase()))
      return { ok: false, refusal: { reason: 'file_dir_collision', name: file.name } };
  }
  return { ok: true, files };
}
