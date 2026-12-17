/**
 * Builds the peers the tests compare, in `dist/`:
 * - the proposed peers: a copy of `packages/` with the accepted proposal 0001, then with
 *   `proposed.patch`, compiled with tsc;
 * - the same test connector, bundled once with the published SDK and once with the proposed one.
 *
 * The published peers are the npm packages of `devDependencies`, used as they are.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, symlinkSync } from 'node:fs';
import { join, relative } from 'node:path';
import { build } from 'vite';

const here = import.meta.dirname;
const root = join(here, '..', '..');
const dist = join(here, 'dist');
const next = join(dist, 'next');
const run = (command: string, args: string[], cwd: string) =>
  execFileSync(command, args, { cwd, stdio: 'inherit' });

rmSync(dist, { recursive: true, force: true });
mkdirSync(join(next, 'node_modules', '@synaplug'), { recursive: true });
cpSync(join(root, 'tsconfig.base.json'), join(next, 'tsconfig.base.json'));
const packages = ['protocol', 'sdk', 'host'];
for (const name of packages) {
  for (const item of ['src', 'package.json', 'tsconfig.build.json'])
    cpSync(join(root, 'packages', name, item), join(next, 'packages', name, item), {
      recursive: true,
    });
  symlinkSync(
    join('..', '..', 'packages', name),
    join(next, 'node_modules', '@synaplug', name),
    'dir',
  );
}
const effort = join(here, '..', 'reasoning-effort', 'proposed.patch');
for (const patch of [effort, join(here, 'proposed.patch')])
  run('git', ['apply', '--directory=' + relative(root, next), patch], root);
for (const name of packages)
  run(
    process.execPath,
    [join(here, 'node_modules', 'typescript', 'bin', 'tsc'), '-p', 'tsconfig.build.json'],
    join(next, 'packages', name),
  );

for (const [name, sdk] of [
  ['published', undefined],
  ['proposed', join(next, 'packages', 'sdk', 'dist', 'index.js')],
] as const)
  await build({
    configFile: false,
    logLevel: 'warn',
    resolve: { alias: sdk ? { '@synaplug/sdk': sdk } : {} },
    build: {
      target: 'node22',
      minify: false,
      outDir: join(dist, 'connectors'),
      emptyOutDir: false,
      lib: {
        entry: join(here, 'peers', 'connector.ts'),
        formats: ['es'],
        fileName: () => name + '.mjs',
      },
      rolldownOptions: { external: /^node:/ },
    },
  });
