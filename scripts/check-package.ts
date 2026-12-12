/**
 * `pnpm package:check`: packs each workspace library as it would be published
 * and checks its archive. Only the protocol includes schemas.
 *
 * - The archive holds `package.json`, `README.md`, `LICENSE`, `dist/` and
 *   `schemas/`, and nothing else: no source map, no test, no build info. Every
 *   entry is a regular file or a directory (no link, no special file), and no
 *   path has an empty, `.` or `..` segment.
 * - Every file named by the `exports` of the packed `package.json` is in the
 *   archive, and so is every committed JSON Schema file.
 * - The packed `package.json` is public, has the version of the source, the
 *   MIT license, no `workspace:`, `link:` or `file:` dependency, no runtime
 *   dependency other than its peer dependencies, and no install script
 *   (`preinstall`, `install`, `postinstall`, `prepare`).
 * - publint finds no error and no warning.
 * - Are the Types Wrong? finds no problem with the types of the entry points,
 *   for an ESM-only package (`--profile esm-only`).
 *
 * Usage:
 *
 *     node scripts/check-package.ts                  # pack with pnpm into a temporary directory
 *     node scripts/check-package.ts --tarball <file> # check an existing archive
 *     node scripts/check-package.ts --release        # also require the fields a release needs
 *
 * `--release` also requires a `repository.url` that names a GitHub repository
 * (npm checks it against the workflow that publishes with provenance), and that
 * no file of the archive holds the `<github-owner>` placeholder.
 *
 * To pack, the script uses the pnpm that runs it (`pnpm package:check`), or else
 * the `pnpm` command of the PATH; without either, it stops with an error.
 */

import { spawnSync, type SpawnSyncOptions } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const libraries = ['protocol', 'sdk', 'host'];

/** Top-level files of the archive, and the directories whose whole contents are expected. */
const ALLOWED_FILES = ['package.json', 'README.md', 'LICENSE'];

/** Lifecycle scripts that npm runs when the package is installed. */
const INSTALL_SCRIPTS = ['preinstall', 'install', 'postinstall', 'prepare'];

/** The placeholder of the GitHub account, to replace before a release. */
const OWNER_PLACEHOLDER = '<github-owner>';

/** Files that must never be published, even under an allowed directory. */
const FORBIDDEN: ReadonlyArray<{ pattern: RegExp; reason: string }> = [
  { pattern: /\.map$/, reason: 'source map (the sources are not published)' },
  { pattern: /\.tsbuildinfo$/, reason: 'TypeScript build info' },
  { pattern: /\.(?:test|spec)\.[cm]?[jt]s$/, reason: 'test file' },
  { pattern: /(?:^|\/)\.[^/]*$/, reason: 'dotfile' },
];

interface PackageJson {
  name?: string;
  version?: string;
  private?: boolean;
  license?: string;
  repository?: string | { type?: string; url?: string; directory?: string };
  exports?: unknown;
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  bin?: string | Record<string, string>;
  scripts?: Record<string, string>;
}

// ── The archive ───────────────────────────────────────────────────────────────

interface Tarball {
  /** The regular files, name → contents. */
  files: Map<string, Buffer>;
  /** The entries that are neither a regular file, a directory nor a header. */
  problems: string[];
}

/**
 * The regular files of a `.tgz` archive (ustar, with pax and GNU long names).
 * Any other kind of entry (a link, a device, a FIFO…) is a problem.
 */
function readTarball(file: string): Tarball {
  const data = gunzipSync(fs.readFileSync(file));
  const files = new Map<string, Buffer>();
  const problems: string[] = [];
  const text = (from: number, length: number) =>
    data
      .subarray(from, from + length)
      .toString('utf8')
      .replace(/\0[\s\S]*$/, '');
  let offset = 0;
  let longName: string | null = null;
  while (offset + 512 <= data.length) {
    if (data.subarray(offset, offset + 512).every((byte) => byte === 0)) break;
    const size = Number.parseInt(text(offset + 124, 12).trim() || '0', 8);
    const type = text(offset + 156, 1) || '0';
    const prefix = text(offset + 257, 6).startsWith('ustar') ? text(offset + 345, 155) : '';
    const name = longName ?? (prefix ? `${prefix}/${text(offset, 100)}` : text(offset, 100));
    const body = data.subarray(offset + 512, offset + 512 + size);
    longName = null;
    if (type === 'x') {
      // A pax extended header: `<length> <key>=<value>\n` records; only `path` matters here.
      for (const match of body.toString('utf8').matchAll(/^\d+ path=(.*)$/gm)) longName = match[1];
    } else if (type === 'L') {
      longName = body.toString('utf8').replace(/\0+$/, '');
    } else if (type === '0' || type === '7') {
      files.set(name, Buffer.from(body));
    } else if (type !== '5' && type !== 'g') {
      problems.push(`${name}: not a regular file (tar type ${type})`);
    }
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  return { files, problems };
}

/** Every file target of an `exports` map, wildcard targets left out. */
function exportTargets(exports: unknown): string[] {
  if (typeof exports === 'string') return exports.includes('*') ? [] : [exports];
  if (Array.isArray(exports)) return exports.flatMap(exportTargets);
  if (typeof exports === 'object' && exports !== null)
    return Object.values(exports).flatMap(exportTargets);
  return [];
}

/** The subpaths of `exports` that declare types: the entry points to check with attw. */
function typedEntryPoints(exports: unknown): string[] {
  if (typeof exports !== 'object' || exports === null || Array.isArray(exports)) return ['.'];
  return Object.entries(exports)
    .filter(([, target]) => typeof target === 'object' && target !== null && 'types' in target)
    .map(([subpath]) => subpath);
}

function repositoryUrl(manifest: PackageJson): string | undefined {
  const repository = manifest.repository;
  return typeof repository === 'string' ? repository : repository?.url;
}

function checkContents(files: Map<string, Buffer>, release: boolean, library: string): string[] {
  const packageDir = path.join(root, 'packages', library);
  const PACKAGE_NAME = '@synaplug/' + library;
  const ALLOWED_DIRS = library === 'protocol' ? ['dist/', 'schemas/'] : ['dist/'];
  const problems: string[] = [];
  const names: string[] = [];
  for (const name of files.keys()) {
    if (name.split('/').some((segment) => segment === '..' || segment === '.' || segment === ''))
      problems.push(`${name}: the path has an empty, "." or ".." segment`);
    else if (!name.startsWith('package/')) problems.push(`${name}: outside the package/ directory`);
    else names.push(name.slice('package/'.length));
  }

  for (const name of names) {
    const allowed =
      ALLOWED_FILES.includes(name) || ALLOWED_DIRS.some((dir) => name.startsWith(dir));
    if (!allowed) problems.push(`${name}: not expected in the archive`);
    for (const { pattern, reason } of FORBIDDEN) {
      if (pattern.test(name)) problems.push(`${name}: ${reason}`);
    }
  }
  for (const name of ALLOWED_FILES) {
    if (!names.includes(name)) problems.push(`${name}: missing`);
  }
  for (const dir of ALLOWED_DIRS) {
    if (!names.some((name) => name.startsWith(dir))) problems.push(`${dir}: missing or empty`);
  }

  const committedSchemas =
    library === 'protocol'
      ? fs
          .readdirSync(path.join(packageDir, 'schemas'))
          .filter((name) => name.endsWith('.schema.json'))
      : [];
  for (const name of committedSchemas) {
    if (!names.includes(`schemas/${name}`)) problems.push(`schemas/${name}: missing`);
  }

  const packed = files.get('package/package.json');
  if (packed === undefined) return problems;
  const manifest = JSON.parse(packed.toString('utf8')) as PackageJson;
  const source = JSON.parse(
    fs.readFileSync(path.join(packageDir, 'package.json'), 'utf8'),
  ) as PackageJson;

  if (manifest.name !== PACKAGE_NAME) problems.push(`package.json: name is not ${PACKAGE_NAME}`);
  if (manifest.version !== source.version)
    problems.push(
      `package.json: version ${String(manifest.version)} differs from the source (${String(source.version)})`,
    );
  if (manifest.private === true) problems.push('package.json: the package is private');
  if (manifest.license !== 'MIT') problems.push('package.json: license is not MIT');
  for (const field of ['dependencies', 'peerDependencies', 'optionalDependencies'] as const) {
    for (const [name, range] of Object.entries(manifest[field] ?? {})) {
      if (/^(?:workspace|link|file):/.test(range))
        problems.push(`package.json: ${field}.${name} is "${range}"`);
    }
  }
  for (const field of ['dependencies', 'optionalDependencies'] as const) {
    if (Object.keys(manifest[field] ?? {}).length > 0)
      problems.push(
        `package.json: the package must have no runtime dependency other than its peer dependencies (${field})`,
      );
  }
  for (const script of INSTALL_SCRIPTS) {
    if (manifest.scripts?.[script] !== undefined)
      problems.push(`package.json: the "${script}" script runs on install`);
  }
  for (const target of exportTargets(manifest.exports)) {
    const name = target.replace(/^\.\//, '');
    if (!names.includes(name))
      problems.push(`package.json: exports names ${target}, not in the archive`);
  }

  if (release) {
    const url = repositoryUrl(manifest);
    if (url === undefined || url === '') problems.push('package.json: repository.url is missing');
    else if (!/^(?:git\+)?https:\/\/github\.com\/[\w.-]+\/[\w.-]+?(?:\.git)?$/.test(url))
      problems.push(`package.json: repository.url "${url}" does not name a GitHub repository`);
    for (const [name, data] of files) {
      if (data.includes(OWNER_PLACEHOLDER))
        problems.push(`${name}: still holds the ${OWNER_PLACEHOLDER} placeholder`);
    }
  }
  return problems;
}

// ── Tools ─────────────────────────────────────────────────────────────────────

function run(command: string, args: string[], options: SpawnSyncOptions = {}): number {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', ...options });
  if (result.error !== undefined) {
    console.error(`package:check: cannot run ${command}: ${result.error.message}`);
    return 1;
  }
  return result.status ?? 1;
}

/** The pnpm that runs this script (`pnpm package:check`), if any. */
function parentPnpm(): string | undefined {
  const execPath = process.env.npm_execpath;
  return execPath !== undefined && /pnpm/.test(path.basename(execPath)) ? execPath : undefined;
}

/** Whether `command` names an executable file in a directory of the PATH. */
function onPath(command: string): boolean {
  const extensions =
    process.platform === 'win32' ? (process.env.PATHEXT ?? '.COM;.EXE;.BAT;.CMD').split(';') : [''];
  return (process.env.PATH ?? '')
    .split(path.delimiter)
    .filter((dir) => dir !== '')
    .some((dir) =>
      extensions.some((extension) => {
        const file = path.join(dir, command + extension);
        try {
          fs.accessSync(file, fs.constants.X_OK);
          return fs.statSync(file).isFile();
        } catch {
          return false;
        }
      }),
    );
}

/** pnpm: the one running this script when there is one, else the one on the PATH. */
function pnpm(args: string[], cwd: string): number {
  const execPath = parentPnpm();
  if (execPath !== undefined) {
    return /\.[cm]?js$/.test(execPath)
      ? run(process.execPath, [execPath, ...args], { cwd })
      : run(execPath, args, { cwd });
  }
  return run('pnpm', args, { cwd, shell: process.platform === 'win32' });
}

/** The path of a command of a root dev dependency, run with the current Node.js. */
function binOf(packageName: string, command: string): string {
  const dir = path.join(root, 'node_modules', ...packageName.split('/'));
  const manifest = JSON.parse(
    fs.readFileSync(path.join(dir, 'package.json'), 'utf8'),
  ) as PackageJson;
  const bin = typeof manifest.bin === 'string' ? manifest.bin : manifest.bin?.[command];
  if (bin === undefined) throw new Error(`${packageName} has no "${command}" command`);
  return path.join(dir, bin);
}

// ── Main ──────────────────────────────────────────────────────────────────────

function check(library: string): number {
  const packageDir = path.join(root, 'packages', library);
  const args = process.argv.slice(2);
  const release = args.includes('--release');
  const tarballIndex = args.indexOf('--tarball');
  const unknown = args.filter(
    (arg, index) =>
      arg !== '--release' &&
      arg !== '--tarball' &&
      (tarballIndex === -1 || index !== tarballIndex + 1),
  );
  if (unknown.length > 0 || (tarballIndex !== -1 && args[tarballIndex + 1] === undefined)) {
    console.error('Usage: node scripts/check-package.ts [--tarball <file>] [--release]');
    return 2;
  }

  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'synaplug-pack-'));
  try {
    let tarball: string;
    if (tarballIndex !== -1) {
      tarball = path.resolve(args[tarballIndex + 1]);
    } else {
      if (parentPnpm() === undefined && !onPath('pnpm')) {
        console.error(
          'package:check: pnpm is needed to pack the package, and it is not on the PATH. ' +
            'Run `pnpm package:check` with pnpm installed (see CONTRIBUTING.md), ' +
            'or check an existing archive with `--tarball <file>`.',
        );
        return 1;
      }
      if (pnpm(['pack', '--pack-destination', scratch], packageDir) !== 0) {
        console.error('package:check: pnpm pack failed.');
        return 1;
      }
      const packed = fs.readdirSync(scratch).filter((name) => name.endsWith('.tgz'));
      if (packed.length !== 1) {
        console.error(`package:check: expected one archive, found ${packed.length}.`);
        return 1;
      }
      tarball = path.join(scratch, packed[0]);
    }

    const { files, problems: entryProblems } = readTarball(tarball);
    const problems = [...entryProblems, ...checkContents(files, release, library)];
    console.log(`package:check: ${path.basename(tarball)}, ${files.size} files.`);
    if (problems.length > 0) {
      console.error(problems.join('\n'));
      console.error(`package:check: ${problems.length} problem(s) in the archive.`);
      return 1;
    }
    console.log('package:check: the contents of the archive are as expected.');

    if (run(process.execPath, [binOf('publint', 'publint'), 'run', tarball, '--strict']) !== 0) {
      console.error('package:check: publint reported a problem.');
      return 1;
    }

    const packed = JSON.parse(files.get('package/package.json')!.toString('utf8')) as PackageJson;
    const attw = [
      binOf('@arethetypeswrong/cli', 'attw'),
      tarball,
      '--profile',
      'esm-only',
      '--no-emoji',
      '--entrypoints',
      ...typedEntryPoints(packed.exports),
    ];
    if (run(process.execPath, attw) !== 0) {
      console.error('package:check: Are the Types Wrong? reported a problem.');
      return 1;
    }
    console.log('package:check: the package is ready to publish.');
    return 0;
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}

// An explicit release archive still belongs to the protocol release workflow.
for (const library of process.argv.includes('--tarball') ? ['protocol'] : libraries) {
  const result = check(library);
  if (result !== 0) {
    process.exitCode = result;
    break;
  }
}
