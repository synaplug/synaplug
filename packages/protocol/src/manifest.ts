/**
 * The manifest of a Synaplug connector.
 *
 * Read literally: the schema is strict (any unknown field makes the manifest
 * invalid, at every strict level). The compatibility check (host, API
 * version, families) is pure and returns a refusal reason.
 *
 * The module knows no application: each host describes itself
 * (`ManifestProduct`) and passes that description to every check.
 *
 * Pure module: depends only on `zod` and its sibling files.
 */

import { z } from 'zod';
import { permissionsSchema } from './permissions.js';
import { SYNAPLUG_PROTOCOL_API, localizedTextSchema } from './protocol.js';

/** The manifest format identifier (protocol v1): the literal `'synaplug/1'`. */
export const MANIFEST_FORMAT = 'synaplug/1' as const;

/**
 * The publisher id reserved for connectors signed with the official key:
 * `'synaplug'`.
 *
 * In this package its one effect is that `readUpdateDeclaration`
 * (`@synaplug/protocol/feed`) refuses the `updates` declaration of a manifest
 * whose id has this publisher part. Which key is the official key, and how a
 * host checks the signature, is not specified.
 */
export const OFFICIAL_PUBLISHER = 'synaplug' as const;

/** A connector id, `<publisher>.<name>`: parts of 1 to 32 and 1 to 48 characters. */
const PLUGIN_ID = /^[a-z0-9][a-z0-9-]{0,31}\.[a-z0-9][a-z0-9-]{0,47}$/;
/** A version, `MAJOR.MINOR.PATCH` (1 to 6 digits each) with an optional prerelease label. */
const SEMVER = /^(\d{1,6})\.(\d{1,6})\.(\d{1,6})(?:-([0-9A-Za-z.-]{1,64}))?$/;
/** A version range: an optional operator (`^`, `~`, `>=`) and a base version `x.y.z`. */
const RANGE = /^(\^|~|>=)?(\d{1,6})\.(\d{1,6})\.(\d{1,6})$/;

/**
 * A plain relative path of 1 to 240 characters: no leading `/`, no backslash,
 * no empty, `.` or `..` segment when split on `/`, and in Unicode
 * Normalization Form C.
 */
const relativePath = z
  .string()
  .min(1)
  .max(240)
  .refine(
    (p) =>
      !p.startsWith('/') &&
      !p.includes('\\') &&
      !p.split('/').some((segment) => segment === '' || segment === '.' || segment === '..') &&
      p === p.normalize('NFC'),
    { message: 'expected a plain relative path' },
  );

/**
 * One setting or secret of a connection, an item of `connection.fields`
 * (strict: an unknown field makes the manifest invalid).
 *
 * The connector sees the values of the non-secret fields in the `settings` of
 * its connection, and the names of the secret fields that have a stored value
 * in `secretsSet`; it reads and writes secret values with `host.secrets.get`
 * and `host.secrets.set`.
 *
 * The schema does not check that `default` matches `type`, and the manifest
 * does not refuse two fields with the same `id`.
 */
export const connectionFieldSchema = z.strictObject({
  /** The field id: pattern `^[a-zA-Z][a-zA-Z0-9_]{0,63}$` (1 to 64 characters). */
  id: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/),
  /**
   * The kind of value: `text`, `secret`, `url`, `number` or `boolean`. The
   * validation a host applies to a `url` or `number` value is not specified.
   */
  type: z.enum(['text', 'secret', 'url', 'number', 'boolean']),
  /** Whether the field is required. Its effect on the host is not specified. */
  required: z.boolean(),
  /** The label shown to the user, as localized text ({@link localizedTextSchema}). */
  label: localizedTextSchema,
  /**
   * The default value: a string of at most 4,096 characters (Unicode code
   * points), a number or a boolean. Whether it applies to a `secret` field is
   * not specified.
   */
  default: z.union([z.string().max(4_096), z.number(), z.boolean()]).optional(),
});

/**
 * One family the connector implements, an item of `capabilities` (strict: an
 * unknown field makes the manifest invalid).
 *
 * {@link readManifest} keeps a declaration only when the host serves its
 * `family` at exactly its `version`.
 */
export const capabilityDeclarationSchema = z.strictObject({
  /**
   * The family name: pattern `^[a-z][a-z0-9]*(?:\.[a-z][a-zA-Z0-9]*)+$`, at
   * most 64 characters (for example `ai.chat`, `design.mockup`).
   */
  family: z
    .string()
    .regex(/^[a-z][a-z0-9]*(?:\.[a-z][a-zA-Z0-9]*)+$/)
    .max(64),
  /** The version of the family: an integer greater than 0. */
  version: z.number().int().positive(),
  /**
   * The features of the family the connector serves: at most 64 items, each
   * at most 64 characters. Not interpreted by {@link readManifest}: each
   * family defines its own features.
   */
  features: z.array(z.string().max(64)).max(64).optional(),
});

/**
 * Updates for a THIRD-PARTY connector from an address signed with its own key
 * (see `thirdPartyUpdates` in `@synaplug/protocol/feed`): `url` of a feed with
 * the shape of `catalog.json`, and the raw Ed25519 public key (32 bytes,
 * standard base64 with padding). Optional field; not followed for the
 * reserved publisher (official connectors follow the catalog):
 * `readUpdateDeclaration` refuses it with the reason `official_publisher`.
 * The address is checked separately (`acceptThirdPartyUrl`).
 *
 * Strict: an unknown field makes the manifest invalid. {@link readManifest}
 * checks only this shape, so it accepts a declaration that
 * `readUpdateDeclaration` refuses.
 */
export const updateDeclarationSchema = z.strictObject({
  /**
   * The address of the update feed: 1 to 1,024 characters (Unicode code
   * points). Its detached signature is at `<url>.sig`.
   */
  url: z.string().min(1).max(1024),
  /**
   * The raw 32-byte Ed25519 public key that signs the feed, in standard base64
   * with padding (44 characters): pattern
   * `^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]=$`.
   */
  publicKey: z.string().regex(/^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]=$/),
});

/**
 * The `synaplug/1` manifest of a connector. Every object of the manifest is
 * strict: a field the schema does not define makes the whole manifest
 * invalid. The schema defines no default value: an optional field that is
 * absent stays absent.
 *
 * Use {@link readManifest} to judge a manifest for one host; this schema
 * checks only its shape.
 */
export const manifestSchema = z.strictObject({
  /** The format identifier: the literal `'synaplug/1'` ({@link MANIFEST_FORMAT}). */
  format: z.literal(MANIFEST_FORMAT),
  /**
   * The connector id, `<publisher>.<name>`: pattern
   * `^[a-z0-9][a-z0-9-]{0,31}\.[a-z0-9][a-z0-9-]{0,47}$` (a publisher part of
   * 1 to 32 characters and a name part of 1 to 48). Nothing checks that its
   * publisher part equals `publisher.id`.
   */
  id: z.string().regex(PLUGIN_ID),
  /**
   * The connector version: `MAJOR.MINOR.PATCH`, each part 1 to 6 decimal
   * digits, optionally followed by `-` and a prerelease label of 1 to 64
   * characters among `0-9`, `A-Z`, `a-z`, `.` and `-`. Build metadata is not
   * accepted; the prerelease label is ignored by every comparison.
   */
  version: z.string().regex(SEMVER),
  /** The publisher (strict). */
  publisher: z.strictObject({
    /** The publisher id: pattern `^[a-z0-9][a-z0-9-]{0,31}$` (1 to 32 characters). */
    id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,31}$/),
    /** The publisher's display name: 1 to 128 characters (Unicode code points). */
    name: z.string().min(1).max(128),
  }),
  /** The connector's display name, as localized text ({@link localizedTextSchema}). */
  name: localizedTextSchema,
  /** The connector's description, as localized text ({@link localizedTextSchema}). */
  description: localizedTextSchema.optional(),
  /**
   * Protocol 1.1: the range of the Synaplug protocol API that the connector
   * serves (`^1.1.0`). It ALONE decides compatibility: the manifest no longer
   * has to name the host applications. Range syntax: an optional operator
   * (`^`, `~`, `>=`) followed by `x.y.z` (see {@link rangeCovers}).
   */
  protocol: z.string().regex(RANGE).optional(),
  /**
   * Optional since protocol 1.1: the API range of a listed host ADDS to
   * `protocol` and narrows it; a host that is not listed is not a refusal.
   * Without `protocol`, the host must be listed (the v1.0 rule).
   *
   * Keys are host ids (pattern `^[a-z][a-z0-9-]{0,31}$`); each value is a
   * strict object whose `api` is the range of that host's own API that the
   * connector serves.
   */
  products: z
    .record(
      z.string().regex(/^[a-z][a-z0-9-]{0,31}$/),
      z.strictObject({ api: z.string().regex(RANGE) }),
    )
    .optional(),
  /**
   * The entry point (strict): `runtime` is the literal `'node'`, and `main` a
   * plain relative path (1 to 240 characters) that must also be the `path` of
   * an item of `files`. The Node.js version and the command line used to
   * start it are not specified.
   */
  entry: z.strictObject({ runtime: z.literal('node'), main: relativePath }),
  /** The families the connector implements: 1 to 16 items ({@link capabilityDeclarationSchema}). */
  capabilities: z.array(capabilityDeclarationSchema).min(1).max(16),
  /** The settings and secrets of a connection (strict). */
  connection: z.strictObject({
    /** A boolean whose meaning is not specified by this package. */
    multiple: z.boolean(),
    /** The fields of a connection: at most 32 items ({@link connectionFieldSchema}). */
    fields: z.array(connectionFieldSchema).max(32),
  }),
  /** The permissions (`permissions.ts`): network, files, processes, environment variables. */
  permissions: permissionsSchema,
  /** Where updates of a third-party connector come from ({@link updateDeclarationSchema}). */
  updates: updateDeclarationSchema.optional(),
  /** The files of the package: 1 to 500 items, each a strict object. */
  files: z
    .array(
      z.strictObject({
        /**
         * The file path: a plain relative path of 1 to 240 characters. Two
         * paths equal after `toLowerCase()` are refused as `duplicate_file`
         * by {@link readManifest}.
         */
        path: relativePath,
        /** The SHA-256 of the file: 64 lowercase hexadecimal characters. */
        sha256: z.string().regex(/^[0-9a-f]{64}$/),
        /** The size of the file: an integer from 0 to 52,428,800 bytes (50 MiB). */
        size: z
          .number()
          .int()
          .nonnegative()
          .max(50 * 1024 * 1024),
      }),
    )
    .min(1)
    .max(500),
});
/** Inferred type of {@link manifestSchema}. */
export type SynaplugManifest = z.infer<typeof manifestSchema>;

/**
 * Why {@link readManifest} refuses a manifest:
 * - `invalid`: the manifest does not match {@link manifestSchema}; `issues`
 *   holds at most 20 entries of the form `<path>: <message>`, where `<path>`
 *   is the dotted path of the faulty value or `(root)`;
 * - `product_not_listed`: no `protocol`, and the host is not listed in
 *   `products`;
 * - `protocol_not_covered`: the `protocol` range (`wanted`) does not cover
 *   the protocol version the host serves (`protocol`);
 * - `api_not_covered`: the host's range in `products` (`wanted`) does not
 *   cover the host's API version (`api`);
 * - `no_known_family`: no declared family is served by the host at the
 *   declared version;
 * - `entry_not_listed`: `entry.main` is not the `path` of an item of `files`;
 * - `duplicate_file`: two `files` paths are equal ignoring case; `path` is
 *   the later one, as written.
 */
export type ManifestRefusal =
  | { reason: 'invalid'; issues: string[] }
  | { reason: 'product_not_listed' }
  | { reason: 'protocol_not_covered'; wanted: string; protocol: string }
  | { reason: 'api_not_covered'; wanted: string; api: string }
  | { reason: 'no_known_family' }
  | { reason: 'entry_not_listed' }
  | { reason: 'duplicate_file'; path: string };

/**
 * The result of {@link readManifest}: on success, the parsed `manifest` and
 * the kept `families` (the declarations the host serves at the declared
 * version, in declaration order); otherwise the {@link ManifestRefusal}.
 */
export type ManifestVerdict =
  | { ok: true; manifest: SynaplugManifest; families: Array<{ family: string; version: number }> }
  | { ok: false; refusal: ManifestRefusal };

interface Version {
  major: number;
  minor: number;
  patch: number;
}

function parseVersion(text: string): Version | null {
  const match = SEMVER.exec(text);
  if (!match) return null;
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) };
}

function compare(a: Version, b: Version): number {
  return a.major - b.major || a.minor - b.minor || a.patch - b.patch;
}

/**
 * True if `version` (x.y.z) falls within `range` (`x.y.z`, `^x.y.z`, `~x.y.z`, `>=x.y.z`).
 *
 * With `base` the version of the range, and versions compared by major, then
 * minor, then patch as numbers, `range` covers `version` when:
 * - no operator: `version` equals `base`;
 * - `>=`: `version` is at least `base`;
 * - `~`: `version` is at least `base`, with the same major and minor;
 * - `^`: `version` is at least `base`, and has the same major if
 *   `base.major > 0`; else the same minor (major 0) if `base.minor > 0`; else
 *   `version` equals `base`.
 *
 * The prerelease label of `version` is ignored
 * (`rangeCovers('^1.1.0', '1.1.0-rc.1')` is `true`).
 *
 * @param range - A range: an optional operator (`^`, `~`, `>=`) followed by
 *   `x.y.z`, each part 1 to 6 digits; no prerelease, whitespace, wildcard or
 *   combination.
 * @param version - A version matching the manifest `version` pattern.
 * @returns `true` if `range` covers `version`; `false` otherwise, and also
 *   when `range` or `version` does not match its syntax.
 */
export function rangeCovers(range: string, version: string): boolean {
  const match = RANGE.exec(range);
  const target = parseVersion(version);
  if (!match || !target) return false;
  const base = { major: Number(match[2]), minor: Number(match[3]), patch: Number(match[4]) };
  if (compare(target, base) < 0) return false;
  switch (match[1]) {
    case undefined:
      return compare(target, base) === 0;
    case '>=':
      return true;
    case '~':
      return target.major === base.major && target.minor === base.minor;
    case '^':
      if (base.major > 0) return target.major === base.major;
      if (base.minor > 0) return target.major === 0 && target.minor === base.minor;
      return compare(target, base) === 0;
    default:
      return false;
  }
}

/**
 * True if `a` is a strictly newer version than `b` (prerelease ignored).
 *
 * Major, minor and patch are compared as numbers (`1.10.0` is newer than
 * `1.9.0`); `isNewerVersion('1.0.0', '1.0.0-beta')` is `false`.
 *
 * @param a - The candidate version.
 * @param b - The version to compare against.
 * @returns `true` if `a` is strictly newer than `b`; `false` otherwise, and
 *   also when either string does not match the manifest `version` pattern.
 */
export function isNewerVersion(a: string, b: string): boolean {
  const va = parseVersion(a);
  const vb = parseVersion(b);
  return va !== null && vb !== null && compare(va, vb) > 0;
}

/** The host that checks a manifest or a catalog: it describes itself, the module knows none. */
export interface ManifestProduct {
  /**
   * The host id, looked up in the `products` of a manifest. An id that does
   * not match `^[a-z][a-z0-9-]{0,31}$` can never be listed there.
   */
  id: string;
  /** The connector API version of this host (`x.y.z`). */
  api: string;
  /**
   * The families the host serves, each at one version (family name to
   * version). A declared capability is kept only when its version is exactly
   * the one given here.
   */
  families: Readonly<Record<string, number>>;
  /** The protocol API version served; defaults to `SYNAPLUG_PROTOCOL_API` (`'1.2.0'`). */
  protocol?: string;
}

/**
 * The result of {@link judgeCompatibility}: `{ ok: true }`, or a refusal that
 * is one of the {@link ManifestRefusal} variants `product_not_listed`,
 * `protocol_not_covered` and `api_not_covered`.
 */
export type CompatibilityVerdict =
  | { ok: true }
  | {
      ok: false;
      refusal: Extract<
        ManifestRefusal,
        { reason: 'product_not_listed' | 'protocol_not_covered' | 'api_not_covered' }
      >;
    };

/**
 * The compatibility of a manifest or of a catalog version:
 * - `protocol` present: its range must cover the protocol version served,
 *   and it alone decides;
 * - a host listed in `products` narrows it: its range must cover the host's
 *   API (also without `protocol`);
 * - neither `protocol` nor a listed host: refusal `product_not_listed` (the v1.0 rule).
 *
 * The rules apply in this order, and the first that fails gives the refusal:
 * 1. with `served` = `product.protocol ?? SYNAPLUG_PROTOCOL_API`: if
 *    `declared.protocol` is present and does not cover `served`,
 *    `{ reason: 'protocol_not_covered', wanted: declared.protocol, protocol: served }`;
 * 2. if `declared.products` has an entry for `product.id` whose `api` range
 *    does not cover `product.api`,
 *    `{ reason: 'api_not_covered', wanted: entry.api, api: product.api }`;
 * 3. if `declared.protocol` is absent and the host is not listed,
 *    `{ reason: 'product_not_listed' }`.
 *
 * A `product.api` or `product.protocol` that is not an `x.y.z` version is
 * never covered.
 *
 * @param declared - The `protocol` and `products` fields of a manifest or of
 *   a catalog version.
 * @param product - The description of the host.
 * @returns `{ ok: true }`, or `{ ok: false, refusal }` with the first failed
 *   rule.
 */
export function judgeCompatibility(
  declared: { protocol?: string; products?: Record<string, { api: string }> },
  product: ManifestProduct,
): CompatibilityVerdict {
  const served = product.protocol ?? SYNAPLUG_PROTOCOL_API;
  if (declared.protocol !== undefined && !rangeCovers(declared.protocol, served)) {
    return {
      ok: false,
      refusal: { reason: 'protocol_not_covered', wanted: declared.protocol, protocol: served },
    };
  }
  const wanted = declared.products?.[product.id];
  if (wanted && !rangeCovers(wanted.api, product.api)) {
    return {
      ok: false,
      refusal: { reason: 'api_not_covered', wanted: wanted.api, api: product.api },
    };
  }
  if (declared.protocol === undefined && !wanted)
    return { ok: false, refusal: { reason: 'product_not_listed' } };
  return { ok: true };
}

/**
 * Reads a manifest and checks that it serves this host (`judgeCompatibility`:
 * protocol range, then listed host), that it declares at least one known
 * family, and that its entry point is listed in `files`. Unknown families are
 * ignored.
 *
 * The checks run in this order and stop at the first refusal:
 * 1. `raw` matches {@link manifestSchema}, otherwise `invalid` (at most 20
 *    issues);
 * 2. {@link judgeCompatibility}: `protocol_not_covered`, `api_not_covered`
 *    or `product_not_listed`;
 * 3. at least one capability is served by the host at exactly its version
 *    (`product.families[family] === version`), otherwise `no_known_family`;
 * 4. no two `files` paths are equal after `toLowerCase()`, otherwise
 *    `duplicate_file` with the later path;
 * 5. `entry.main` equals, case-sensitively, the `path` of an item of `files`,
 *    otherwise `entry_not_listed`.
 *
 * It does not check the `updates` declaration beyond its shape, nor that
 * `publisher.id` equals {@link publisherOf}`(id)`.
 *
 * @param raw - The decoded manifest (the result of `JSON.parse`).
 * @param product - The description of the host that judges the manifest.
 * @returns `{ ok: true, manifest, families }` with the parsed manifest and the
 *   kept family declarations, in declaration order (a repeated declaration
 *   appears twice); otherwise `{ ok: false, refusal }`.
 */
export function readManifest(raw: unknown, product: ManifestProduct): ManifestVerdict {
  const parsed = manifestSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      refusal: {
        reason: 'invalid',
        issues: parsed.error.issues
          .slice(0, 20)
          .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`),
      },
    };
  }
  const manifest = parsed.data;
  const compatibility = judgeCompatibility(manifest, product);
  if (!compatibility.ok) return { ok: false, refusal: compatibility.refusal };
  const families = manifest.capabilities
    .filter((capability) => product.families[capability.family] === capability.version)
    .map((capability) => ({ family: capability.family, version: capability.version }));
  if (families.length === 0) return { ok: false, refusal: { reason: 'no_known_family' } };

  const seen = new Set<string>();
  for (const file of manifest.files) {
    const folded = file.path.toLowerCase();
    if (seen.has(folded))
      return { ok: false, refusal: { reason: 'duplicate_file', path: file.path } };
    seen.add(folded);
  }
  if (!manifest.files.some((file) => file.path === manifest.entry.main)) {
    return { ok: false, refusal: { reason: 'entry_not_listed' } };
  }
  return { ok: true, manifest, families };
}

/**
 * The publisher of an id of the form `<publisher>.<name>`.
 *
 * @param pluginId - A connector id (`publisherOf('acme.llm')` is `'acme'`).
 * @returns The part of `pluginId` before its first `.`. The id is assumed to
 *   contain one: on a string without `.`, the result is the string without
 *   its last character (`publisherOf('acme')` is `'acm'`). Ids that pass
 *   {@link manifestSchema} always contain a `.`.
 */
export function publisherOf(pluginId: string): string {
  return pluginId.slice(0, pluginId.indexOf('.'));
}
