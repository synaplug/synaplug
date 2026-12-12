import { Buffer } from 'node:buffer';
import * as crypto from 'node:crypto';
import * as zlib from 'node:zlib';

export interface PackInput {
  manifest: Record<string, unknown>;

  files: ReadonlyMap<string, Uint8Array>;

  signature?: (manifestBytes: Buffer) => string;
}

export interface Packed {
  zip: Buffer;
  manifestBytes: Buffer;
}

interface ZipEntry {
  name: string;
  data: Buffer;
}

/** Exact bytes covered by the signature, including the sorted list of file digests. */
export function manifestWithFiles(
  manifest: Record<string, unknown>,
  files: ReadonlyMap<string, Uint8Array>,
): Buffer {
  const listed = [...files.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([path, bytes]) => ({
      path,
      sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
      size: bytes.byteLength,
    }));
  return Buffer.from(`${JSON.stringify({ ...manifest, files: listed }, null, 2)}\n`, 'utf-8');
}

export function pack(input: PackInput): Packed {
  if (input.files.size + (input.signature ? 2 : 1) > 500)
    throw new Error('Too many package entries');
  const limit = 50 * 1024 * 1024;
  let size = 0;
  const files = new Map<string, Buffer>();
  for (const [path, data] of input.files) {
    size += data.byteLength;
    if (size > limit) throw new Error('Package exceeds 50 MiB');
    files.set(path, Buffer.from(data));
  }
  const names = new Set(['manifest.json', 'signature.json']);
  for (const path of files.keys()) {
    const key = path.normalize('NFC').toLowerCase();
    if (
      path.length > 240 ||
      names.has(key) ||
      path !== path.normalize('NFC') ||
      path.includes('\\') ||
      path.includes(':') ||
      path
        .split('/')
        .some(
          (s) =>
            !s ||
            s === '.' ||
            s === '..' ||
            /[. ]$/.test(s) ||
            /^(con|nul|prn|aux|com[1-9]|lpt[1-9])(\.|$)/i.test(s),
        ) ||
      Array.from(path).some(
        (c) => c.charCodeAt(0) < 32 || (c.charCodeAt(0) >= 127 && c.charCodeAt(0) <= 159),
      )
    )
      throw new Error('Invalid or duplicate package path');
    names.add(key);
  }
  for (const key of names) {
    const parts = key.split('/');
    parts.pop();
    while (parts.length > 0) {
      if (names.has(parts.join('/'))) throw new Error('Package file collides with a directory');
      parts.pop();
    }
  }
  const manifestBytes = manifestWithFiles(input.manifest, files);
  const entries: ZipEntry[] = [{ name: 'manifest.json', data: manifestBytes }];
  if (input.signature)
    entries.push({
      name: 'signature.json',
      data: Buffer.from(input.signature(Buffer.from(manifestBytes)), 'utf-8'),
    });
  if (size + entries.reduce((n, e) => n + e.data.length, 0) > limit)
    throw new Error('Package exceeds 50 MiB');
  for (const [name, bytes] of [...files.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
    entries.push({ name, data: bytes });
  }
  return { zip: writeZip(entries), manifestBytes };
}

function writeZip(entries: readonly ZipEntry[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf-8');
    // Store highly compressible files so readers can enforce a 100:1 expansion limit.
    const deflated = zlib.deflateRawSync(entry.data);
    const store = entry.data.length > 1024 * 1024 && entry.data.length > 100 * deflated.length;
    const compressed = store ? entry.data : deflated;
    const method = store ? 0 : 8;
    const crc = zlib.crc32(entry.data) >>> 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(entry.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, compressed);

    const mode = 0o100644;
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE((3 << 8) | 20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(entry.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE((mode << 16) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += 30 + name.length + compressed.length;
  }
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, eocd]);
}
