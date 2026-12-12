import { test, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';
import { pack, manifestWithFiles } from '../src/pack.js';

test('hashes sorted files, signs the exact manifest and writes its bytes first', () => {
  const bytes = Buffer.from('example');
  const files = new Map([
    ['z.js', bytes],
    ['a.js', Buffer.alloc(0)],
  ]);
  const manifest = { id: 'acme.echo' };
  const expected = manifestWithFiles(manifest, new Map([...files].reverse()));
  const { zip, manifestBytes } = pack({
    files,
    manifest,
    signature: (data) => {
      expect(data).toEqual(expected);
      return '{}';
    },
  });
  expect(manifestBytes).toEqual(expected);
  const start = 30 + zip.readUInt16LE(26);
  expect(zip.subarray(30, start).toString()).toBe('manifest.json');
  expect(inflateRawSync(zip.subarray(start, start + zip.readUInt32LE(18)))).toEqual(expected);
  expect(JSON.parse(expected.toString()).files[1]).toEqual({
    path: 'z.js',
    size: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  });
  expect(zip.includes('signature.json')).toBe(true);
});
test.each([
  'manifest.json',
  'SIGNATURE.json',
  '/a',
  '../a',
  'a/../b',
  'a\\b',
  'a//b',
  'A.JS',
  'a.js/child',
])('refuses invalid paths and collisions (%s)', (path) => {
  expect(() =>
    pack({
      manifest: {},
      files: new Map([
        ['a.js', Buffer.alloc(0)],
        [path, Buffer.alloc(0)],
      ]),
    }),
  ).toThrow();
});

test('stores highly compressible files without exceeding the host ratio limit', () => {
  const { zip } = pack({ manifest: {}, files: new Map([['data', Buffer.alloc(1024 * 1024 + 1)]]) });
  const next = 30 + zip.readUInt16LE(26) + zip.readUInt32LE(18);
  expect(zip.readUInt16LE(next + 8)).toBe(0);
});
test('counts the generated manifest towards the package size limit', () => {
  const bytes = Buffer.alloc(1024 * 1024);
  const files = new Map(Array.from({ length: 50 }, (_, i) => [String(i), bytes] as const));
  expect(() => pack({ manifest: {}, files })).toThrow('50 MiB');
});
