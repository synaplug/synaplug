import * as fs from 'fs';
import * as path from 'path';
import { describe, expect, it } from 'vitest';

/**
 * `src/` is the pure module of the connector protocol, read both by the host
 * and by the connector. It imports only `zod` and its own files under
 * `src/`, and touches no environment API: no network, no disk, no clock, no
 * randomness. The main entry point (`src/`, outside `src/feed/`) never imports
 * the separate `feed` entry point (`src/feed/`), which may import it.
 */

const DIR = path.resolve(import.meta.dirname, '../src');

const sourceFiles = fs
  .readdirSync(DIR, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
  .map((entry) =>
    path.relative(DIR, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'),
  )
  .sort();

const read = (file: string): string => fs.readFileSync(path.join(DIR, file), 'utf-8');

function specifiers(source: string): string[] {
  const found: string[] = [];
  for (const match of source.matchAll(/\b(?:import|export)\b[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]/g)) {
    found.push(match[1]);
  }
  for (const match of source.matchAll(/\bimport\s*['"]([^'"]+)['"]/g)) found.push(match[1]);
  for (const match of source.matchAll(/\b(?:require|import)\s*\(\s*['"`]([^'"`]+)['"`]/g)) {
    found.push(match[1]);
  }
  return found;
}

const ENVIRONMENT_API =
  /\b(?:process\.|window\.|document\.|globalThis\.|global\.|self\.|fetch\(|require\(|import\(|__dirname|__filename|Buffer\b|console\.|crypto\.|setTimeout\(|setInterval\(|setImmediate\(|queueMicrotask\(|Date\.now\(|new Date\(|Date\(|Math\.random\(|performance\.|TextDecoder\b|TextEncoder\b|new URL\(|URLSearchParams\b|AbortController\b|XMLHttpRequest\b|WebSocket\b|localStorage\b|navigator\.)/;

/** The code of a file, without comments or string literals. */
function code(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|\s)\/\/.*$/gm, '$1')
    .replace(/`(?:[^`\\]|\\.)*`/g, '``')
    .replace(/'(?:[^'\\\n]|\\.)*'/g, "''")
    .replace(/"(?:[^"\\\n]|\\.)*"/g, '""');
}

describe('src: a pure module', () => {
  it('reads exactly the files of the module', () => {
    expect(sourceFiles).toEqual([
      'feed/catalog.ts',
      'feed/index.ts',
      'feed/thirdPartyUpdates.ts',
      'imageGeneration.ts',
      'index.ts',
      'jsonRpc.ts',
      'manifest.ts',
      'mockup.ts',
      'modelEvidence.ts',
      'permissions.ts',
      'pricing.ts',
      'protocol.ts',
      'rpcPeer.ts',
    ]);
  });

  it('imports only zod and files of src/, nothing outside src/', () => {
    const offending = sourceFiles.flatMap((file) =>
      specifiers(read(file))
        .filter(
          (spec) =>
            spec !== 'zod' &&
            !(
              /^\.\.?\/(?:[A-Za-z0-9]+\/)*[A-Za-z0-9]+\.js$/.test(spec) &&
              sourceFiles.includes(
                path.posix.join(path.posix.dirname(file), spec).replace(/\.js$/, '.ts'),
              )
            ),
        )
        .map((spec) => `${file} → ${spec}`),
    );
    expect(offending).toEqual([]);
  });

  it('the main entry point never imports src/feed/', () => {
    const offending = sourceFiles
      .filter((file) => !file.startsWith('feed/'))
      .flatMap((file) =>
        specifiers(read(file))
          .filter((spec) => spec.startsWith('.'))
          .filter((spec) => {
            const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), spec));
            return target === 'feed' || target.startsWith('feed/');
          })
          .map((spec) => `${file} → ${spec}`),
      );
    expect(offending).toEqual([]);
  });

  it('touches no environment API', () => {
    const offending = sourceFiles.filter((file) => ENVIRONMENT_API.test(code(read(file))));
    expect(offending).toEqual([]);
  });

  it.each(['', 'feed/'])('%sindex.ts re-exports every file, and nothing else', (dir) => {
    const index = read(`${dir}index.ts`);
    const exported = [...index.matchAll(/^export \* from '\.\/([A-Za-z]+)\.js';$/gm)].map(
      (match) => `${dir}${match[1]}.ts`,
    );
    expect(exported.sort()).toEqual(
      sourceFiles.filter(
        (file) =>
          file !== `${dir}index.ts` &&
          path.posix.dirname(file) === (dir === '' ? '.' : dir.slice(0, -1)),
      ),
    );
    expect(
      code(index)
        .replace(/^export \* from '';$/gm, '')
        .trim(),
    ).toBe('');
  });

  it('the detection sees a call, not a literal or a comment', () => {
    expect(ENVIRONMENT_API.test(code('const t = Date.now();'))).toBe(true);
    expect(ENVIRONMENT_API.test(code('const d = new TextDecoder();'))).toBe(true);
    expect(ENVIRONMENT_API.test(code("const s = 'fetch(url)';"))).toBe(false);
    expect(ENVIRONMENT_API.test(code('// console.log(x)'))).toBe(false);
    expect(specifiers("import { x } from 'node:fs';")).toEqual(['node:fs']);
    expect(specifiers("export * from '../utils/x';")).toEqual(['../utils/x']);
  });
});
