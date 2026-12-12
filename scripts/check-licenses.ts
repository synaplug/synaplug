/**
 * `pnpm licenses:check`: checks the licenses of the runtime dependencies of
 * every library under packages/.
 *
 * The runtime dependencies are the `dependencies`, `peerDependencies` and
 * `optionalDependencies` of each package manifest, and theirs,
 * recursively, as installed in `node_modules`. Development dependencies are
 * not shipped and are not checked. A package passes when its `license` field
 * is one of the permissive licenses below, or an SPDX expression of them
 * (`A OR B` needs one allowed side, `A AND B` needs both).
 *
 * An optional peer dependency that is not installed is skipped; any other
 * dependency that cannot be found fails the check (run `pnpm install` first).
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const libraries = ['protocol', 'sdk', 'host'];

/** The licenses a runtime dependency may have (SPDX identifiers). */
const ALLOWED = new Set(['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', '0BSD']);

interface PackageJson {
  name: string;
  version: string;
  license?: string | { type?: string };
  licenses?: Array<{ type?: string }>;
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  peerDependenciesMeta?: Record<string, { optional?: boolean }>;
  optionalDependencies?: Record<string, string>;
}

/** The license of a package as one SPDX expression, from `license` or the legacy `licenses`. */
function licenseOf(manifest: PackageJson): string | null {
  if (typeof manifest.license === 'string') return manifest.license;
  if (typeof manifest.license?.type === 'string') return manifest.license.type;
  const types = (manifest.licenses ?? []).map((license) => license.type).filter(Boolean);
  return types.length > 0 ? types.join(' OR ') : null;
}

/**
 * Whether an SPDX expression grants an allowed license. Without parentheses,
 * AND binds tighter than OR: the expression passes when one OR branch has only
 * allowed terms. With parentheses, it passes only when every term is allowed
 * (a conservative reading). A `WITH` exception never passes.
 */
function isAllowed(expression: string): boolean {
  const tokens = expression.replace(/[()]/g, ' ').trim().split(/\s+/);
  if (tokens.includes('WITH')) return false;
  const terms = tokens.filter((token) => token !== 'AND' && token !== 'OR');
  if (/[()]/.test(expression)) return terms.every((term) => ALLOWED.has(term));
  return tokens
    .join(' ')
    .split(' OR ')
    .some((branch) => branch.split(' AND ').every((term) => ALLOWED.has(term)));
}

/** The directory of an installed package, found as Node.js resolves bare specifiers from `from`. */
function findPackage(name: string, from: string): string | null {
  let dir = from;
  for (;;) {
    if (path.basename(dir) !== 'node_modules') {
      const candidate = path.join(dir, 'node_modules', ...name.split('/'));
      if (fs.existsSync(path.join(candidate, 'package.json'))) return fs.realpathSync(candidate);
    }
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

function readManifest(dir: string): PackageJson {
  return JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')) as PackageJson;
}

interface Edge {
  name: string;
  optional: boolean;
}

function runtimeEdges(manifest: PackageJson): Edge[] {
  const edges: Edge[] = [];
  for (const name of Object.keys(manifest.dependencies ?? {}))
    edges.push({ name, optional: false });
  for (const name of Object.keys(manifest.optionalDependencies ?? {}))
    edges.push({ name, optional: true });
  for (const name of Object.keys(manifest.peerDependencies ?? {}))
    edges.push({ name, optional: manifest.peerDependenciesMeta?.[name]?.optional === true });
  return edges;
}

function check(library: string): number {
  const packageDir = path.join(root, 'packages', library);
  const problems: string[] = [];
  const seen = new Map<string, { id: string; license: string | null }>();
  const queue: Array<{ dir: string; via: string }> = [];

  const published = readManifest(packageDir);
  for (const edge of runtimeEdges(published)) {
    const dir = findPackage(edge.name, packageDir);
    if (dir !== null) queue.push({ dir, via: published.name });
    else if (!edge.optional)
      problems.push(`${edge.name} (required by ${published.name}): not installed`);
  }

  while (queue.length > 0) {
    const { dir, via } = queue.shift()!;
    if (seen.has(dir)) continue;
    const manifest = readManifest(dir);
    const id = `${manifest.name}@${manifest.version}`;
    const license = licenseOf(manifest);
    seen.set(dir, { id, license });
    if (license === null) problems.push(`${id} (required by ${via}): no license field`);
    else if (!isAllowed(license))
      problems.push(`${id} (required by ${via}): license "${license}" is not allowed`);
    for (const edge of runtimeEdges(manifest)) {
      const child = findPackage(edge.name, dir);
      if (child !== null) queue.push({ dir: child, via: id });
      else if (!edge.optional) problems.push(`${edge.name} (required by ${id}): not installed`);
    }
  }

  const rows = [...seen.values()].sort((a, b) => a.id.localeCompare(b.id));
  for (const row of rows) console.log(`  ${row.id}: ${row.license ?? '(none)'}`);
  if (problems.length > 0) {
    console.error(problems.join('\n'));
    console.error(`licenses:check: ${problems.length} problem(s).`);
    return 1;
  }
  console.log(
    `licenses:check: ${rows.length} runtime dependencies of ${published.name}, all under ${[...ALLOWED].join(', ')}.`,
  );
  return 0;
}

for (const library of libraries) if (check(library) !== 0) process.exitCode = 1;
