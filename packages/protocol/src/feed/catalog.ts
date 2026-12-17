/**
 * The signed connector catalog. The catalog's address is supplied by the
 * host; it is signed with an Ed25519 key dedicated to connectors.
 *
 * `catalog.json` is a signed index of the connectors a publisher distributes.
 * Its detached Ed25519 signature (`catalog.json.sig`) is computed over, and
 * verified against, the EXACT BYTES of the file before any parsing; this
 * module only reads a document that has already been verified.
 *
 * Strict schema: an unknown field makes the catalog be refused (a new shape
 * goes through `format + 1`, which older hosts refuse without applying
 * anything). Decisions are pure: the current time (`now`, in milliseconds)
 * and the last accepted `serial` are inputs.
 *
 * Pure module: depends only on `zod` and its sibling files.
 */

import { z } from 'zod';
import { isNewerVersion, judgeCompatibility } from '../manifest.js';
import { localizedTextSchema } from '../protocol.js';

/**
 * File name of the catalog: `"catalog.json"`.
 *
 * The catalog's address is supplied by the host, and the catalog is signed
 * with an Ed25519 key dedicated to connectors. Not enforced by this module:
 * it never sees a file name.
 */
export const CATALOG_FILE_NAME = 'catalog.json';
/**
 * File name of the catalog's detached Ed25519 signature: `"catalog.json.sig"`.
 *
 * The signature is computed over, and verified against, the exact bytes of
 * `catalog.json` before any parsing. Verifying it is the host's job; the
 * encoding of the `.sig` file is not specified. Not enforced by this module.
 */
export const CATALOG_SIGNATURE_FILE_NAME = 'catalog.json.sig';
/**
 * The format this version reads: `1`. {@link catalogSchema} requires `format`
 * to equal it. A new shape goes through `format + 1`, which older hosts refuse
 * without applying anything.
 */
export const CATALOG_FORMAT = 1;
/**
 * Maximum size of a `catalog.json`: 1,048,576 bytes (1 MiB). The host reads
 * the file as a stream and cuts it off beyond this size.
 *
 * Not enforced by this module, which only receives an already decoded
 * document. Whether the same limit applies to a third-party feed, and what
 * limit applies to a `.sig` file, is not specified.
 */
export const CATALOG_MAX_BYTES = 1024 * 1024;
/**
 * Validity period of a published catalog: 90 days.
 *
 * Not enforced: neither {@link readCatalog} nor {@link judgeCatalog} checks
 * it. Only `expiresAt` is judged against `now`, so a catalog whose
 * `expiresAt` is any time after `publishedAt` is accepted.
 */
export const CATALOG_VALIDITY_DAYS = 90;
/**
 * Maximum size of a referenced package: 62,914,560 bytes (60 MiB), the
 * largest package a host is expected to open. {@link catalogVersionSchema}
 * uses it as the maximum of `size`.
 */
export const CATALOG_PACKAGE_MAX_BYTES = 60 * 1024 * 1024;

const PLUGIN_ID = /^[a-z0-9][a-z0-9-]{0,31}\.[a-z0-9][a-z0-9-]{0,47}$/;
const SEMVER = /^\d{1,6}\.\d{1,6}\.\d{1,6}(?:-[0-9A-Za-z.-]{1,64})?$/;
const RANGE = /^(\^|~|>=)?\d{1,6}\.\d{1,6}\.\d{1,6}$/;
const ISO_INSTANT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/;

/** The path of a URL: safe characters only, no `..`, no query, no fragment. */
const PATH_PART = '/(?:[A-Za-z0-9._~%+-]+/)*[A-Za-z0-9._~%+-]*';
const HTTPS_URL = new RegExp(
  `^https://[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?(?:\\.[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?)+(?::\\d{1,5})?${PATH_PART}$`,
);
const LOOPBACK_URL = new RegExp(
  `^http://(?:127\\.0\\.0\\.1|localhost|\\[::1\\]):\\d{1,5}${PATH_PART}$`,
);

// ── ISO time, without a clock ─────────────────────────────────────────────────

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const isLeap = (year: number): boolean => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

/** Days since 1970-01-01 of a Gregorian calendar date (the "days from civil" algorithm). */
function daysFromCivil(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const mp = (month + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146_097 + doe - 719_468;
}

/**
 * Milliseconds since the epoch of an instant `YYYY-MM-DDTHH:MM:SS(.mmm)Z`, or
 * `null`. Reads the text without a clock, using the "days from civil"
 * algorithm over the Gregorian calendar.
 *
 * An accepted instant matches `YYYY-MM-DDTHH:MM:SSZ` or
 * `YYYY-MM-DDTHH:MM:SS.fZ` with 1 to 3 fractional digits (`T` and `Z`
 * uppercase, no offset other than `Z`), with a four-digit year, a month from
 * 1 to 12, a day that exists in that month (29 February only in leap years),
 * an hour from 0 to 23, and minutes and seconds from 0 to 59 (no leap second).
 * For accepted instants the result equals what `Date.parse` returns for the
 * same text.
 *
 * @param text - The instant, as written in `publishedAt` or `expiresAt`.
 * @returns Milliseconds since 1970-01-01T00:00:00Z, or `null` when the text
 *   does not match the form above or names a date or time that does not exist.
 */
export function isoInstantMs(text: string): number | null {
  const match = ISO_INSTANT.exec(text);
  if (!match) return null;
  const [year, month, day, hour, minute, second] = match.slice(1, 7).map(Number);
  const millis = match[7] === undefined ? 0 : Number(match[7].padEnd(3, '0'));
  if (month < 1 || month > 12) return null;
  const monthDays = month === 2 && isLeap(year) ? 29 : DAYS_IN_MONTH[month - 1];
  if (day < 1 || day > monthDays || hour > 23 || minute > 59 || second > 59) return null;
  return (
    ((daysFromCivil(year, month, day) * 24 + hour) * 60 + minute) * 60_000 + second * 1000 + millis
  );
}

const instant = z
  .string()
  .refine((text) => isoInstantMs(text) !== null, { message: 'ISO instant (UTC) expected' });

// ── Schema ────────────────────────────────────────────────────────────────────

/**
 * One version of a connector in a feed (strict object: an unknown field is
 * refused).
 *
 * `protocol` and `products` follow the manifest rule (`judgeCompatibility`):
 * a version with neither `protocol` nor an entry for the host does not serve
 * that host. The schema accepts such a version, which then never serves any
 * host ({@link servesProduct} returns `false`).
 */
export const catalogVersionSchema = z.strictObject({
  /**
   * The version, `MAJOR.MINOR.PATCH` with 1 to 6 digits per part, optionally
   * followed by `-` and a prerelease of 1 to 64 characters from
   * `[0-9A-Za-z.-]`. No build metadata. Unique within one connector (exact
   * string).
   */
  version: z.string().regex(SEMVER),
  /**
   * Protocol 1.1: the protocol API range, like the manifest's `protocol`; it
   * decides on its own. A range is `x.y.z`, `>=x.y.z`, `~x.y.z` or `^x.y.z`,
   * with 1 to 6 digits per part.
   */
  protocol: z.string().regex(RANGE).optional(),
  /**
   * Named products and the API range required per product, as in the
   * manifest: narrows `protocol`. Keys are host product ids matching
   * `^[a-z][a-z0-9-]{0,31}$` (1 to 32 characters); each value is a strict
   * object `{ api: <range> }`, with the same range pattern as `protocol`.
   */
  products: z
    .record(
      z.string().regex(/^[a-z][a-z0-9-]{0,31}$/),
      z.strictObject({ api: z.string().regex(RANGE) }),
    )
    .optional(),
  /**
   * The capability families this version provides: 1 to 16 elements. Each
   * `family` matches `^[a-z][a-z0-9]*(?:\.[a-z][a-zA-Z0-9]*)+$`, at most 64
   * characters; each `version` is an integer of 1 or more. A host serves the
   * version only if it serves one of these families at that exact version.
   */
  families: z
    .array(
      z.strictObject({
        family: z
          .string()
          .regex(/^[a-z][a-z0-9]*(?:\.[a-z][a-zA-Z0-9]*)+$/)
          .max(64),
        version: z.number().int().positive(),
      }),
    )
    .min(1)
    .max(16),
  /**
   * Size of the package, in bytes: an integer from 1 to 62,914,560
   * ({@link CATALOG_PACKAGE_MAX_BYTES}, 60 MiB). Which bytes it describes is
   * not specified, and this module never checks a downloaded package against
   * it.
   */
  size: z.number().int().positive().max(CATALOG_PACKAGE_MAX_BYTES),
  /**
   * SHA-256 digest of the package: 64 lowercase hexadecimal characters. Which
   * bytes it describes is not specified, and this module never checks a
   * downloaded package against it.
   */
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  /**
   * Absolute URL of the package, at most 1,024 characters: https, or http on
   * the loopback interface (test setups only, judged by `acceptUrl`). The
   * schema requires {@link catalogUrlKind} to return `https` or `loopback`,
   * whatever the host's options; the host's options are applied later.
   */
  url: z
    .string()
    .max(1024)
    .refine((url) => catalogUrlKind(url) !== null, { message: 'absolute https URL expected' }),
  /**
   * `true` marks a withdrawn version: it is never offered, and a connector
   * installed at that version is updated, rolled back or disabled
   * ({@link planUpdates}).
   */
  withdrawn: z.boolean(),
});
/** Inferred type of {@link catalogVersionSchema}. */
export type CatalogVersion = z.infer<typeof catalogVersionSchema>;

/** One connector in a feed, with its versions (strict object: an unknown field is refused). */
export const catalogPluginSchema = z.strictObject({
  /**
   * The connector id, `<publisher>.<name>`: matches
   * `^[a-z0-9][a-z0-9-]{0,31}\.[a-z0-9][a-z0-9-]{0,47}$` (publisher part 1 to
   * 32 characters, name part 1 to 48). Unique within a feed.
   */
  id: z.string().regex(PLUGIN_ID),
  /**
   * The connector's name, as localized text: keys of 2 to 8 characters,
   * values of at most 512 characters. No minimum number of entries (`{}` is
   * accepted), and keys are not checked as language tags.
   */
  name: localizedTextSchema,
  /** The connector's description, optional, as localized text (same bounds as `name`). */
  description: localizedTextSchema.optional(),
  /**
   * The publisher: a strict object whose `id` matches `^[a-z0-9][a-z0-9-]{0,31}$`
   * (1 to 32 characters) and whose `name` has 1 to 128 characters. The schema
   * does not require `id` to equal the part of the connector id before the
   * dot.
   */
  publisher: z.strictObject({
    id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,31}$/),
    name: z.string().min(1).max(128),
  }),
  /** The versions of the connector: 1 to 200 elements, each `version` string unique. */
  versions: z.array(catalogVersionSchema).min(1).max(200),
});
/** Inferred type of {@link catalogPluginSchema}. */
export type CatalogPlugin = z.infer<typeof catalogPluginSchema>;

/**
 * A feed in the `catalog.json` format: the host's catalog, or a third-party
 * feed. The catalog's address is supplied by the host, and it is signed with
 * an Ed25519 key dedicated to connectors; this schema only reads a document
 * whose signature has already been verified over its exact bytes.
 *
 * Strict at every level: an unknown field makes the whole document refused.
 * A new shape goes through `format + 1`, which older hosts refuse without
 * applying anything. No field has a default value.
 *
 * Cross-field rules: `expiresAt` is strictly later than `publishedAt` (issue
 * on `expiresAt`); connector `id` values are unique (issue `duplicate id`);
 * within one connector, `version` strings are unique (issue
 * `duplicate version`).
 */
export const catalogSchema = z
  .strictObject({
    /** The format: the literal `1` ({@link CATALOG_FORMAT}). */
    format: z.literal(CATALOG_FORMAT),
    /**
     * Serial number: an integer from 1 to 9,007,199,254,740,991
     * (`Number.MAX_SAFE_INTEGER`). It never goes backwards from one accepted
     * feed to the next ({@link judgeCatalog}).
     */
    serial: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    /** Publication instant, in UTC ({@link isoInstantMs}). Not compared with `now`. */
    publishedAt: instant,
    /**
     * Expiry instant, in UTC ({@link isoInstantMs}), strictly later than
     * `publishedAt`. The feed is refused at and after this instant.
     */
    expiresAt: instant,
    /** The connectors listed: 0 to 500 elements, `id` values unique. */
    plugins: z.array(catalogPluginSchema).max(500),
  })
  .superRefine((catalog, context) => {
    const published = isoInstantMs(catalog.publishedAt);
    const expires = isoInstantMs(catalog.expiresAt);
    if (published !== null && expires !== null && expires <= published) {
      context.addIssue({
        code: 'custom',
        path: ['expiresAt'],
        message: 'expiresAt must be later than publishedAt',
      });
    }
    const ids = new Set<string>();
    catalog.plugins.forEach((plugin, index) => {
      if (ids.has(plugin.id))
        context.addIssue({
          code: 'custom',
          path: ['plugins', index, 'id'],
          message: 'duplicate id',
        });
      ids.add(plugin.id);
      const versions = new Set<string>();
      plugin.versions.forEach((entry, at) => {
        if (versions.has(entry.version)) {
          context.addIssue({
            code: 'custom',
            path: ['plugins', index, 'versions', at, 'version'],
            message: 'duplicate version',
          });
        }
        versions.add(entry.version);
      });
    });
  });
/** Inferred type of {@link catalogSchema}. */
export type PluginCatalog = z.infer<typeof catalogSchema>;

/**
 * The kind of a catalog URL: `https`, `loopback` (http on the loopback
 * interface), or `null` (refused).
 *
 * Refused when the URL contains `/../` or `/./`, or ends with `/..`.
 * Otherwise:
 * - `https`: `https://`, then a host name of at least two dot-separated
 *   labels, each of 1 to 64 lowercase letters, digits and inner hyphens,
 *   starting and ending with a letter or digit; an optional `:` and 1 to 5
 *   digits; then a path that starts with `/`, made of non-empty segments of
 *   `[A-Za-z0-9._~%+-]` (the last segment may be empty);
 * - `loopback`: `http://`, then `127.0.0.1`, `localhost` or `[::1]`, a
 *   mandatory `:` and 1 to 5 digits, then a path of the same form.
 *
 * As a consequence a query, a fragment, user information, uppercase letters
 * in the host name, a single-label host, a trailing dot, an empty segment, a
 * missing path or another scheme are refused. The port is not range-checked.
 *
 * @param url - The URL to classify.
 * @returns `'https'`, `'loopback'`, or `null` when the URL is refused.
 */
export function catalogUrlKind(url: string): 'https' | 'loopback' | null {
  if (url.includes('/../') || url.endsWith('/..') || url.includes('/./')) return null;
  if (HTTPS_URL.test(url)) return 'https';
  if (LOOPBACK_URL.test(url)) return 'loopback';
  return null;
}

/**
 * Is the URL accepted? Loopback only when the host allows it (test setups).
 *
 * The rule for the host's own catalog and its packages. It does not look at
 * the address the host name designates: `https://10.0.0.1/catalog.json` is
 * accepted. Third-party URLs follow {@link acceptThirdPartyUrl}.
 *
 * @param url - The URL to judge.
 * @param options - `allowLoopback`: whether a URL of kind `loopback` is
 *   accepted (test setups only).
 * @returns `true` for a URL of kind `https`, or of kind `loopback` when
 *   `allowLoopback` is `true`; `false` otherwise.
 */
export function acceptUrl(url: string, options: { allowLoopback: boolean }): boolean {
  const kind = catalogUrlKind(url);
  return kind === 'https' || (kind === 'loopback' && options.allowLoopback);
}

// ── Third-party URLs: never the local network, never a special address ───────

const IPV4_DOTTED =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;

/** A private or special IPv4 address (four octets): local network, loopback, link-local, CGNAT, multicast, reserved. */
function isSpecialIpv4(octets: readonly number[]): boolean {
  const [a, b, c] = octets;
  return (
    a === 0 || // 0.0.0.0/8, including 0.0.0.0
    a === 10 || // 10/8
    a === 127 || // loopback
    (a === 100 && b >= 64 && b <= 127) || // 100.64/10, CGNAT
    (a === 169 && b === 254) || // link-local, cloud metadata endpoints
    (a === 172 && b >= 16 && b <= 31) || // 172.16/12
    (a === 192 && b === 168) || // 192.168/16
    (a === 192 && b === 0 && (c === 0 || c === 2)) || // 192.0.0/24, 192.0.2/24
    (a === 198 && (b === 18 || b === 19)) || // 198.18/15, benchmarking
    (a === 198 && b === 51 && c === 100) || // documentation
    (a === 203 && b === 0 && c === 113) || // documentation
    a >= 224 // multicast, reserved, broadcast
  );
}

/** The eight 16-bit groups of an IPv6 address (trailing IPv4 form included), or `null`. */
function ipv6Groups(text: string): number[] | null {
  let body = text.toLowerCase();
  const tail: number[] = [];
  const v4 = /^(.*:)(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(body);
  if (v4) {
    const quad = IPV4_DOTTED.exec(v4[2]);
    if (!quad) return null;
    const [a, b, c, d] = quad.slice(1, 5).map(Number);
    tail.push((a << 8) | b, (c << 8) | d);
    body = v4[1].endsWith('::') ? v4[1] : v4[1].slice(0, -1);
  }
  const halves = body.split('::');
  if (halves.length > 2) return null;
  const parse = (part: string): number[] | null => {
    if (part === '') return [];
    const groups = part.split(':');
    if (groups.some((group) => !/^[0-9a-f]{1,4}$/.test(group))) return null;
    return groups.map((group) => parseInt(group, 16));
  };
  const head = parse(halves[0]);
  const rest = halves.length === 2 ? parse(halves[1]) : [];
  if (head === null || rest === null) return null;
  const known = head.length + rest.length + tail.length;
  if (halves.length === 1) return known === 8 ? [...head, ...tail] : null;
  if (known > 7) return null;
  return [...head, ...new Array<number>(8 - known).fill(0), ...rest, ...tail];
}

/** A private or special IPv6 address: `::`, `::1`, fc00::/7, fe80::/10, multicast, documentation, or an IPv4-mapped or IPv4-compatible address that is special. */
function isSpecialIpv6(groups: readonly number[]): boolean {
  const [g0, g1, g2, g3, g4, g5, g6, g7] = groups;
  const zeroHead = g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0;
  if (zeroHead && g5 === 0 && g6 === 0 && (g7 === 0 || g7 === 1)) return true; // `::`, `::1`
  const embedded = [g6 >> 8, g6 & 0xff, g7 >> 8, g7 & 0xff];
  if (zeroHead && (g5 === 0xffff || g5 === 0)) return isSpecialIpv4(embedded); // ::ffff:a.b.c.d, ::a.b.c.d
  if (g0 === 0x64 && g1 === 0xff9b) return isSpecialIpv4(embedded); // NAT64
  if ((g0 & 0xfe00) === 0xfc00) return true; // fc00::/7
  if ((g0 & 0xffc0) === 0xfe80) return true; // fe80::/10
  if ((g0 & 0xff00) === 0xff00) return true; // multicast
  if (g0 === 0x2001 && g1 === 0x0db8) return true; // documentation
  return false;
}

/**
 * A literal IP address (dotted IPv4, or IPv6, brackets allowed) that is
 * private or special. Also used to judge the addresses returned by DNS
 * resolution. A string that is not an IP address yields `false`.
 *
 * IPv4 blocks refused: `0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10`,
 * `127.0.0.0/8`, `169.254.0.0/16`, `172.16.0.0/12`, `192.0.0.0/24`,
 * `192.0.2.0/24`, `192.168.0.0/16`, `198.18.0.0/15`, `198.51.100.0/24`,
 * `203.0.113.0/24`, and `224.0.0.0` and above.
 *
 * IPv6 addresses refused: `::` and `::1`; `fc00::/7`; `fe80::/10`;
 * `ff00::/8`; `2001:db8::/32`; an IPv4-mapped (`::ffff:a.b.c.d`),
 * IPv4-compatible (`::a.b.c.d`) or NAT64 (`64:ff9b::/32`) address whose
 * embedded IPv4 address is refused, written in dotted form or as two
 * hexadecimal groups. An optional zone (`%en0`) of an IPv6 address is
 * ignored. These lists are exhaustive: other special-purpose blocks are not
 * refused.
 *
 * @param address - A literal IP address: a canonical dotted IPv4 address, or
 *   an IPv6 address with or without brackets.
 * @returns `true` when the address is private or special, and for any IPv6
 *   form that cannot be parsed (for example `1::2::3`); `false` for a public
 *   address and for a string that is neither a canonical dotted IPv4 address
 *   nor contains `:` (for example `example.org` or `10.1`).
 */
export function isPrivateOrSpecialAddress(address: string): boolean {
  const text = address.startsWith('[') && address.endsWith(']') ? address.slice(1, -1) : address;
  const quad = IPV4_DOTTED.exec(text);
  if (quad) return isSpecialIpv4(quad.slice(1, 5).map(Number));
  if (!text.includes(':')) return false;
  const groups = ipv6Groups(text.split('%')[0]);
  // An unparseable IPv6 form is never accepted.
  return groups === null ? true : isSpecialIpv6(groups);
}

/**
 * Is the host name of a third-party URL refused outright, without DNS?
 * `localhost` and `*.localhost`; a private or special IP address; and any
 * ambiguous numeric form (a last label made of digits or `0x…` outside a
 * canonical dotted IPv4: a URL parser would read it as an IPv4 address, for
 * example `0177.0.0.1` or `10.1`).
 *
 * The name is lowercased and one trailing dot is removed first. Any literal
 * IPv6 address (a name that starts with `[` or contains `:`) is refused, even
 * a public one. A canonical dotted IPv4 address (four decimal octets 0 to 255,
 * without leading zeros) is refused only when it is private or special, with
 * the IPv4 blocks of {@link isPrivateOrSpecialAddress}.
 *
 * @param host - The host name of the URL, without the port.
 * @returns `true` when the host name is refused, `false` otherwise.
 */
export function isForbiddenThirdPartyHost(host: string): boolean {
  const name = host.toLowerCase().replace(/\.$/, '');
  if (name === 'localhost' || name.endsWith('.localhost')) return true;
  if (name.startsWith('[') || name.includes(':')) return true; // literal IPv6: never for a third party
  if (IPV4_DOTTED.test(name)) return isSpecialIpv4(name.split('.').map(Number));
  const last = name.split('.').pop() ?? '';
  return /^(?:\d+|0x[0-9a-f]*)$/.test(last);
}

/** The host name of an `https://` URL accepted by `catalogUrlKind`, without the port. */
function hostOf(url: string): string | null {
  return /^https:\/\/([^/:]+)/.exec(url)?.[1] ?? null;
}

/**
 * Is a THIRD-PARTY URL (feed, signature, package) accepted? https only, to a
 * public host name (`isForbiddenThirdPartyHost`); in test setups, http on the
 * loopback interface, as for the catalog. DNS resolution is judged
 * separately, by the host's network layer, before each request.
 *
 * Before each request, the host's network layer refuses a host name any of
 * whose resolved addresses is private or special
 * ({@link isPrivateOrSpecialAddress}). How redirects are followed is not
 * specified.
 *
 * @param url - The third-party URL to judge.
 * @param options - `allowLoopback`: whether a URL of kind `loopback` is
 *   accepted (test setups only).
 * @returns `true` for a URL of kind `https` whose host name is not refused by
 *   {@link isForbiddenThirdPartyHost}, or of kind `loopback` when
 *   `allowLoopback` is `true`; `false` otherwise.
 */
export function acceptThirdPartyUrl(url: string, options: { allowLoopback: boolean }): boolean {
  const kind = catalogUrlKind(url);
  if (kind === 'loopback') return options.allowLoopback;
  if (kind !== 'https') return false;
  const host = hostOf(url);
  return host !== null && !isForbiddenThirdPartyHost(host);
}

/**
 * The result of {@link readCatalog}: the catalog, or at most 20 issues, each
 * formatted as `<path>: <message>`, where `<path>` is the dotted path of the
 * offending value (for example `plugins.0.versions.1.version`) or `(root)`.
 * The text of the messages comes from the schema library and is not part of
 * the format.
 */
export type CatalogReading = { ok: true; catalog: PluginCatalog } | { ok: false; issues: string[] };

/**
 * Reads a catalog that is ALREADY VERIFIED (signature) and decoded (`JSON.parse`).
 *
 * The detached Ed25519 signature is verified by the host over the exact bytes
 * of the file, before any parsing; this function never sees bytes. It checks
 * the value against {@link catalogSchema}.
 *
 * @param raw - The decoded document.
 * @returns `{ ok: true, catalog }`, or `{ ok: false, issues }` with at most
 *   20 issues when the document does not match {@link catalogSchema} (unknown
 *   field, `format` other than {@link CATALOG_FORMAT}, bound exceeded,
 *   invalid instant or URL, duplicate id or version, `expiresAt` not later
 *   than `publishedAt`).
 */
export function readCatalog(raw: unknown): CatalogReading {
  const parsed = catalogSchema.safeParse(raw);
  if (parsed.success) return { ok: true, catalog: parsed.data };
  return {
    ok: false,
    issues: parsed.error.issues
      .slice(0, 20)
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`),
  };
}

// ── Decisions ─────────────────────────────────────────────────────────────────

/**
 * Why {@link judgeCatalog} refuses a feed: `serial_rollback` (its `serial` is
 * lower than the last one accepted) or `expired` (`now` is at or after its
 * `expiresAt`).
 */
export type CatalogRefusal = 'serial_rollback' | 'expired';

/**
 * Can the catalog be used? `serial` never goes backwards (the same serial is
 * the same catalog read again), and the catalog has not expired at `now`
 * (freeze protection: a catalog held back by a third party stops being used).
 *
 * Pure: the current time and the last accepted serial are inputs. The checks
 * run in order: serial first, then expiry. `publishedAt` is not compared with
 * `now`, and `CATALOG_VALIDITY_DAYS` is not checked. Where `lastSerialSeen`
 * is stored, its initial value and when it is updated are not specified.
 *
 * @param catalog - A catalog returned by {@link readCatalog}.
 * @param input - `now`: the current time, in milliseconds since the Unix
 *   epoch; `lastSerialSeen`: the last accepted `serial`.
 * @returns `{ ok: true }`, or `{ ok: false, reason }` with `serial_rollback`
 *   when `catalog.serial < lastSerialSeen` (a serial equal to it is
 *   accepted), or `expired` when `now >= expiresAt`.
 */
export function judgeCatalog(
  catalog: PluginCatalog,
  input: { now: number; lastSerialSeen: number },
): { ok: true } | { ok: false; reason: CatalogRefusal } {
  if (catalog.serial < input.lastSerialSeen) return { ok: false, reason: 'serial_rollback' };
  const expires = isoInstantMs(catalog.expiresAt);
  if (expires === null || input.now >= expires) return { ok: false, reason: 'expired' };
  return { ok: true };
}

/**
 * This host product: its short name, its connector API version, the families
 * it serves, and the protocol version (defaults to `SYNAPLUG_PROTOCOL_API`).
 */
export interface CatalogProduct {
  /** Short name of the host product, matched against the keys of a version's `products`. */
  id: string;
  /** The host's connector API version, matched against `products[id].api`. */
  api: string;
  /** The families the host serves, with their version; a version must match exactly. */
  families: Readonly<Record<string, number>>;
  /** The protocol API version served; defaults to `SYNAPLUG_PROTOCOL_API` (`1.2.0`). */
  protocol?: string;
}

/**
 * A version this product can install: the protocol range first, then the
 * product's own range if the product is named (`judgeCompatibility`, the
 * manifest rule), and at least one known family.
 *
 * The `protocol` range, if present, must cover `product.protocol`; the range
 * listed for `product.id` in `products`, if present, must cover
 * `product.api`; at least one of the two must be present. A version with
 * neither never serves any host.
 *
 * @param entry - The version entry.
 * @param product - The host product.
 * @returns `true` when the entry is compatible and at least one item of
 *   `entry.families` has `product.families[family] === version`; `false`
 *   otherwise. Withdrawal and URL are not looked at.
 */
export function servesProduct(entry: CatalogVersion, product: CatalogProduct): boolean {
  if (!judgeCompatibility(entry, product).ok) return false;
  return entry.families.some((family) => product.families[family.family] === family.version);
}

/** `a` before `b` in descending version order (prerelease ignored, then text order). */
function newestFirst(a: CatalogVersion, b: CatalogVersion): number {
  if (isNewerVersion(a.version, b.version)) return -1;
  if (isNewerVersion(b.version, a.version)) return 1;
  return a.version < b.version ? 1 : a.version > b.version ? -1 : 0;
}

/** A connector this host can install, with its installable versions ({@link installableOffers}). */
export interface CatalogOffer {
  /** The connector `id`. */
  pluginId: string;
  /** The connector `name` (localized text). */
  name: Record<string, string>;
  /** The connector `description` (localized text); present only when the connector has one. */
  description?: Record<string, string>;
  /** The connector `publisher`. */
  publisher: { id: string; name: string };
  /**
   * The installable versions, newest first; never a withdrawn version.
   *
   * Versions are ordered by numeric `MAJOR.MINOR.PATCH`, prerelease ignored;
   * ties are broken by descending string comparison, so a prerelease sorts
   * before its release (`1.0.1-rc.1`, `1.0.0-beta`, `1.0.0`).
   */
  versions: CatalogVersion[];
}

/**
 * What this product and API can install: per connector, its non-withdrawn versions that serve the product.
 *
 * For each connector, in catalog order, keeps the versions that are not
 * withdrawn, that serve the product ({@link servesProduct}), and whose `url`
 * passes {@link acceptUrl}. The catalog is not judged here: call
 * {@link judgeCatalog} first.
 *
 * @param catalog - A catalog returned by {@link readCatalog}.
 * @param product - The host product.
 * @param options - `allowLoopback`: whether loopback package URLs are
 *   accepted (test setups only).
 * @returns One offer per connector that has at least one such version, with
 *   its versions newest first; a connector without any is left out.
 */
export function installableOffers(
  catalog: PluginCatalog,
  product: CatalogProduct,
  options: { allowLoopback: boolean },
): CatalogOffer[] {
  const offers: CatalogOffer[] = [];
  for (const plugin of catalog.plugins) {
    const versions = plugin.versions
      .filter(
        (entry) =>
          !entry.withdrawn && servesProduct(entry, product) && acceptUrl(entry.url, options),
      )
      .sort(newestFirst);
    if (versions.length === 0) continue;
    offers.push({
      pluginId: plugin.id,
      name: plugin.name,
      ...(plugin.description && { description: plugin.description }),
      publisher: plugin.publisher,
      versions,
    });
  }
  return offers;
}

/** An installed connector, as seen by the update plan. */
export interface InstalledForUpdate {
  /** The connector id. */
  pluginId: string;
  /** The version currently served (`current`). */
  version: string;
  /** The previous version, kept on disk, or `null`. */
  previousVersion: string | null;
}

/**
 * What remains to be done if updating away from a withdrawn version fails:
 * go back to the previous version kept on disk (`rollback`, `to`), or disable
 * the connector (`disable`).
 */
export type WithdrawnFallback = { kind: 'rollback'; to: string } | { kind: 'disable' };

/**
 * One action of an update plan ({@link planUpdates}), for one installed
 * connector: `update`, `rollback` or `disable`. How a host carries out an
 * action (checking the package against `size` and `sha256`, what disabling
 * means) is not specified.
 */
export type UpdateAction =
  /** Install `to`; `ifFails`: the installed version is withdrawn, and this is the fallback if the installation fails. */
  | {
      kind: 'update';
      pluginId: string;
      from: string;
      to: CatalogVersion;
      ifFails: WithdrawnFallback | null;
    }
  /** The installed version is withdrawn: go back to the previous version kept on disk. */
  | { kind: 'rollback'; pluginId: string; withdrawn: string; to: string }
  /** The installed version is withdrawn and no safe previous version exists: disable the connector. */
  | { kind: 'disable'; pluginId: string; withdrawn: string };

/**
 * The result of {@link planUpdates}: `refused` with the reason when the feed
 * cannot be used (no action at all), or `ok` with the feed's `serial` and at
 * most one action per installed connector, in the order of `installed`.
 */
export type UpdatePlan =
  | { kind: 'refused'; reason: CatalogRefusal }
  | { kind: 'ok'; serial: number; actions: UpdateAction[] };

/** The input of {@link planUpdates}. */
export interface PlanInput {
  /** A catalog returned by {@link readCatalog}. */
  catalog: PluginCatalog;
  /** The host product. */
  product: CatalogProduct;
  /** The installed connectors. */
  installed: readonly InstalledForUpdate[];
  /** The current time, in milliseconds since the Unix epoch. */
  now: number;
  /** The last accepted `serial`. */
  lastSerialSeen: number;
  /** Whether loopback package URLs are accepted (test setups only). */
  allowLoopback: boolean;
}

/**
 * The update plan for the installed connectors this catalog covers: for each
 * one, the highest version STRICTLY greater than the installed one, not
 * withdrawn, that serves this product; if the installed version is withdrawn
 * and no update exists, the previous version kept on disk (unless the
 * catalog withdraws it too), otherwise disabling. A connector absent from
 * the catalog is left untouched. An expired catalog, or one whose `serial`
 * went backwards, decides nothing.
 *
 * The best update is the first version, in the newest-first order of
 * {@link installableOffers}, that is strictly newer than the installed one
 * (prerelease ignored); its URL passes {@link acceptUrl}. The installed
 * version is withdrawn when the catalog lists that exact version string with
 * `withdrawn: true`. The previous version is safe when it is not `null`,
 * differs from the installed version and is not marked withdrawn; a previous
 * version the catalog does not list counts as safe, and it is checked neither
 * against the product nor against {@link acceptUrl}. When an update exists
 * and the installed version is withdrawn, the fallback goes in `ifFails`.
 *
 * @param input - The catalog, the host product, the installed connectors, the
 *   current time, the last accepted serial, and whether loopback is allowed.
 * @returns `{ kind: 'refused', reason }` when {@link judgeCatalog} refuses the
 *   catalog; otherwise `{ kind: 'ok', serial, actions }`.
 */
export function planUpdates(input: PlanInput): UpdatePlan {
  const verdict = judgeCatalog(input.catalog, {
    now: input.now,
    lastSerialSeen: input.lastSerialSeen,
  });
  if (!verdict.ok) return { kind: 'refused', reason: verdict.reason };
  const actions: UpdateAction[] = [];
  for (const installed of input.installed) {
    const plugin = input.catalog.plugins.find((candidate) => candidate.id === installed.pluginId);
    if (!plugin) continue;
    const entryOf = (version: string) => plugin.versions.find((entry) => entry.version === version);
    const installedWithdrawn = entryOf(installed.version)?.withdrawn === true;
    const best = installableOffers({ ...input.catalog, plugins: [plugin] }, input.product, {
      allowLoopback: input.allowLoopback,
    })[0]?.versions.find((entry) => isNewerVersion(entry.version, installed.version));

    let fallback: WithdrawnFallback | null = null;
    if (installedWithdrawn) {
      const previous = installed.previousVersion;
      const previousSafe =
        previous !== null &&
        previous !== installed.version &&
        entryOf(previous)?.withdrawn !== true;
      fallback = previousSafe ? { kind: 'rollback', to: previous } : { kind: 'disable' };
    }

    if (best) {
      actions.push({
        kind: 'update',
        pluginId: plugin.id,
        from: installed.version,
        to: best,
        ifFails: fallback,
      });
    } else if (fallback?.kind === 'rollback') {
      actions.push({
        kind: 'rollback',
        pluginId: plugin.id,
        withdrawn: installed.version,
        to: fallback.to,
      });
    } else if (fallback?.kind === 'disable') {
      actions.push({ kind: 'disable', pluginId: plugin.id, withdrawn: installed.version });
    }
  }
  return { kind: 'ok', serial: input.catalog.serial, actions };
}

/**
 * Is a version withdrawn by this catalog? Used when installing from a package
 * signed by the catalog's publisher, checked against the last valid catalog.
 *
 * @param catalog - The last valid catalog.
 * @param pluginId - The connector id.
 * @param version - The exact version string.
 * @returns `true` when the catalog lists that exact version of that connector
 *   with `withdrawn: true`; `false` otherwise, including for a connector or
 *   version the catalog does not list.
 */
export function isWithdrawnInCatalog(
  catalog: PluginCatalog,
  pluginId: string,
  version: string,
): boolean {
  return (
    catalog.plugins
      .find((plugin) => plugin.id === pluginId)
      ?.versions.some((entry) => entry.version === version && entry.withdrawn) === true
  );
}
