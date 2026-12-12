import * as zlib from 'node:zlib';
import {
  PACKAGE_LIMITS,
  judgePackageEntries,
  type PackageEntry,
  type PackageRefusal,
} from './packageRules.js';

export const MAX_PACKAGE_FILE_BYTES = 60 * 1024 * 1024;

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;

export type ZipReadRefusal =
  | PackageRefusal
  | { reason: 'not_a_zip' }
  | { reason: 'file_too_large'; bytes: number }
  | { reason: 'unsupported'; detail: string }
  | { reason: 'corrupt'; name: string };

export type ZipRead =
  { ok: true; files: Map<string, Buffer> } | { ok: false; refusal: ZipReadRefusal };

interface CentralEntry extends PackageEntry {
  method: number;
  flags: number;
  nameBytes: Buffer;
  crc: number;
  localOffset: number;
}

function findEocd(buffer: Buffer): number {
  const stop = Math.max(0, buffer.length - 22 - 0xffff);
  for (let i = buffer.length - 22; i >= stop; i--) {
    if (buffer.readUInt32LE(i) === EOCD) return i;
  }
  return -1;
}

export function readZipBuffer(buffer: Buffer): ZipRead {
  if (buffer.length > MAX_PACKAGE_FILE_BYTES)
    return { ok: false, refusal: { reason: 'file_too_large', bytes: buffer.length } };
  const eocd = findEocd(buffer);
  if (eocd < 0) return { ok: false, refusal: { reason: 'not_a_zip' } };
  const disk = buffer.readUInt16LE(eocd + 4);
  const cdDisk = buffer.readUInt16LE(eocd + 6);
  const count = buffer.readUInt16LE(eocd + 10);
  const cdSize = buffer.readUInt32LE(eocd + 12);
  const cdOffset = buffer.readUInt32LE(eocd + 16);
  if (disk !== 0 || cdDisk !== 0)
    return { ok: false, refusal: { reason: 'unsupported', detail: 'multi-disk archive' } };
  if (count === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    return { ok: false, refusal: { reason: 'unsupported', detail: 'ZIP64' } };
  }
  if (count > PACKAGE_LIMITS.maxEntries)
    return { ok: false, refusal: { reason: 'too_many_entries', count } };
  if (
    cdOffset + cdSize !== eocd ||
    buffer.readUInt16LE(eocd + 8) !== count ||
    eocd + 22 + buffer.readUInt16LE(eocd + 20) !== buffer.length
  )
    return { ok: false, refusal: { reason: 'not_a_zip' } };

  const entries: CentralEntry[] = [];
  let at = cdOffset;
  for (let i = 0; i < count; i++) {
    if (at + 46 > eocd || buffer.readUInt32LE(at) !== CENTRAL)
      return { ok: false, refusal: { reason: 'not_a_zip' } };
    const madeBy = buffer.readUInt16LE(at + 4);
    const flags = buffer.readUInt16LE(at + 8);
    const method = buffer.readUInt16LE(at + 10);
    const crc = buffer.readUInt32LE(at + 16);
    const compressedSize = buffer.readUInt32LE(at + 20);
    const uncompressedSize = buffer.readUInt32LE(at + 24);
    const nameLength = buffer.readUInt16LE(at + 28);
    const extraLength = buffer.readUInt16LE(at + 30);
    const commentLength = buffer.readUInt16LE(at + 32);
    const external = buffer.readUInt32LE(at + 38);
    const localOffset = buffer.readUInt32LE(at + 42);
    if (nameLength > 1024 || at + 46 + nameLength + extraLength + commentLength > eocd)
      return { ok: false, refusal: { reason: 'not_a_zip' } };
    const nameBytes = buffer.subarray(at + 46, at + 46 + nameLength);
    const name = flags & 0x800 ? nameBytes.toString('utf-8') : nameBytes.toString('latin1');
    at += 46 + nameLength + extraLength + commentLength;

    if (flags & 0x1)
      return { ok: false, refusal: { reason: 'unsupported', detail: `encrypted entry ${name}` } };
    if (
      compressedSize === 0xffffffff ||
      uncompressedSize === 0xffffffff ||
      localOffset === 0xffffffff
    ) {
      return { ok: false, refusal: { reason: 'unsupported', detail: 'ZIP64' } };
    }
    const unixMode = madeBy >> 8 === 3 ? external >>> 16 : 0;
    const isSymlink = (unixMode & 0o170000) === 0o120000;
    const isDirectory = name.endsWith('/') || (unixMode & 0o170000) === 0o040000;
    if (!isDirectory && method !== 0 && method !== 8) {
      return {
        ok: false,
        refusal: { reason: 'unsupported', detail: `method ${method} : ${name}` },
      };
    }
    entries.push({
      name,
      compressedSize,
      uncompressedSize,
      isDirectory,
      isSymlink,
      method,
      flags,
      nameBytes,
      crc,
      localOffset,
    });
  }

  if (at !== eocd) return { ok: false, refusal: { reason: 'not_a_zip' } };
  const verdict = judgePackageEntries(entries);
  if (!verdict.ok) return verdict;

  const files = new Map<string, Buffer>();
  // Validate disjoint local records before inflating any entry.
  let previousEnd = 0;
  const ranges = [];
  for (const entry of entries.sort((a, b) => a.localOffset - b.localOffset)) {
    const name = entry.name.normalize('NFC');
    const local = entry.localOffset;
    if (
      local < previousEnd ||
      local + 30 > cdOffset ||
      buffer.readUInt32LE(local) !== LOCAL ||
      buffer.readUInt16LE(local + 6) !== entry.flags ||
      buffer.readUInt16LE(local + 8) !== entry.method ||
      !buffer
        .subarray(local + 30, local + 30 + buffer.readUInt16LE(local + 26))
        .equals(entry.nameBytes) ||
      (!(entry.flags & 8) &&
        (buffer.readUInt32LE(local + 14) !== entry.crc ||
          buffer.readUInt32LE(local + 18) !== entry.compressedSize ||
          buffer.readUInt32LE(local + 22) !== entry.uncompressedSize))
    )
      return { ok: false, refusal: { reason: 'corrupt', name } };
    const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    const end = start + entry.compressedSize;
    if (end > cdOffset || (entry.method === 0 && entry.compressedSize !== entry.uncompressedSize))
      return { ok: false, refusal: { reason: 'corrupt', name } };
    previousEnd = end;
    if (!entry.isDirectory) ranges.push({ entry, start, end, name });
  }
  for (const { entry, start, end, name } of ranges) {
    const raw = buffer.subarray(start, end);
    let data: Buffer;
    try {
      data =
        entry.method === 0
          ? Buffer.from(raw)
          : zlib.inflateRawSync(raw, { maxOutputLength: Math.max(1, entry.uncompressedSize) });
    } catch {
      return { ok: false, refusal: { reason: 'corrupt', name } };
    }
    if (data.length !== entry.uncompressedSize || zlib.crc32(data) >>> 0 !== entry.crc) {
      return { ok: false, refusal: { reason: 'corrupt', name } };
    }
    files.set(name, data);
  }
  return { ok: true, files };
}
