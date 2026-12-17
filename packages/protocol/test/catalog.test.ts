import { describe, expect, it } from 'vitest';
import {
  acceptUrl,
  catalogUrlKind,
  installableOffers,
  isWithdrawnInCatalog,
  isoInstantMs,
  judgeCatalog,
  planUpdates,
  readCatalog,
  type CatalogVersion,
  type PluginCatalog,
} from '../src/feed/index.js';
import { TEST_HOST, TEST_HOST_ID } from './support/testHost.js';

const PRODUCT = TEST_HOST;
const DAY = 24 * 60 * 60_000;
const NOW = Date.UTC(2026, 10, 18, 12, 0, 0);

function version(v: string, extra: Partial<CatalogVersion> = {}): CatalogVersion {
  return {
    version: v,
    products: { [TEST_HOST_ID]: { api: '^1.0.0' } },
    families: [{ family: 'ai.chat', version: 1 }],
    size: 1234,
    sha256: 'a'.repeat(64),
    url: `https://catalog.example.org/plugins/synaplug.fake/${v}/synaplug.fake-${v}.synaplug`,
    withdrawn: false,
    ...extra,
  };
}

function catalog(versions: CatalogVersion[], extra: Partial<PluginCatalog> = {}): PluginCatalog {
  return {
    format: 1,
    serial: 5,
    publishedAt: new Date(NOW - DAY).toISOString(),
    expiresAt: new Date(NOW + 89 * DAY).toISOString(),
    plugins: [
      {
        id: 'synaplug.fake',
        name: { en: 'Fake' },
        publisher: { id: 'synaplug', name: 'Synaplug' },
        versions,
      },
    ],
    ...extra,
  };
}

const plan = (
  c: PluginCatalog,
  installed: { version: string; previousVersion?: string | null },
  lastSerialSeen = 0,
  now = NOW,
) =>
  planUpdates({
    catalog: c,
    product: PRODUCT,
    installed: [
      {
        pluginId: 'synaplug.fake',
        version: installed.version,
        previousVersion: installed.previousVersion ?? null,
      },
    ],
    now,
    lastSerialSeen,
    allowLoopback: false,
  });

describe('isoInstantMs: an ISO instant read without a clock', () => {
  it('returns the milliseconds of Date.parse for valid instants', () => {
    for (const text of [
      '2026-11-18T12:00:00.000Z',
      '2000-02-29T23:59:59Z',
      '1970-01-01T00:00:00Z',
      '2099-12-31T00:00:00.5Z',
    ]) {
      expect(isoInstantMs(text)).toBe(Date.parse(text));
    }
  });

  it('refuses an instant outside the calendar or not in UTC', () => {
    for (const text of [
      '2026-02-29T00:00:00Z',
      '2026-13-01T00:00:00Z',
      '2026-11-18T24:00:00Z',
      '2026-11-18T12:00:00+01:00',
      '2026-11-18',
    ]) {
      expect(isoInstantMs(text)).toBeNull();
    }
  });
});

describe('readCatalog: strict schema', () => {
  it('reads a well-formed catalog', () => {
    expect(readCatalog(catalog([version('1.0.0')]))).toMatchObject({ ok: true });
  });

  it('refuses an unknown field, a duplicate version, an unknown format, dates in reverse order', () => {
    expect(readCatalog({ ...catalog([version('1.0.0')]), mirror: 'x' }).ok).toBe(false);
    expect(
      readCatalog(
        catalog([version('1.0.0', { channel: 'beta' } as unknown as Partial<CatalogVersion>)]),
      ).ok,
    ).toBe(false);
    expect(readCatalog(catalog([version('1.0.0'), version('1.0.0')])).ok).toBe(false);
    expect(readCatalog({ ...catalog([version('1.0.0')]), format: 2 }).ok).toBe(false);
    expect(
      readCatalog(catalog([version('1.0.0')], { expiresAt: new Date(NOW - 2 * DAY).toISOString() }))
        .ok,
    ).toBe(false);
  });

  it('refuses a URL that is not absolute https (except loopback, judged separately)', () => {
    for (const url of [
      'http://catalog.example.org/plugins/x.synaplug',
      'https://user:pw@catalog.example.org/x',
      'https://catalog.example.org/x?y=1',
      'https://catalog.example.org/a/../b',
      'file:///etc/passwd',
      '/plugins/x.synaplug',
    ]) {
      expect(readCatalog(catalog([version('1.0.0', { url })])).ok, url).toBe(false);
    }
    expect(catalogUrlKind('http://127.0.0.1:4100/plugins/x.synaplug')).toBe('loopback');
    expect(acceptUrl('http://127.0.0.1:4100/plugins/x.synaplug', { allowLoopback: false })).toBe(
      false,
    );
    expect(acceptUrl('http://127.0.0.1:4100/plugins/x.synaplug', { allowLoopback: true })).toBe(
      true,
    );
  });
});

describe('judgeCatalog: rollback and freeze protection', () => {
  it('a serial going backwards is refused, the same serial is accepted (catalog read again)', () => {
    expect(judgeCatalog(catalog([version('1.0.0')]), { now: NOW, lastSerialSeen: 6 })).toEqual({
      ok: false,
      reason: 'serial_rollback',
    });
    expect(judgeCatalog(catalog([version('1.0.0')]), { now: NOW, lastSerialSeen: 5 })).toEqual({
      ok: true,
    });
  });

  it('an expired catalog is refused', () => {
    expect(
      judgeCatalog(catalog([version('1.0.0')]), { now: NOW + 90 * DAY, lastSerialSeen: 0 }),
    ).toEqual({ ok: false, reason: 'expired' });
  });
});

describe('installableOffers: what this product and API can install', () => {
  it('drops versions that are withdrawn, for another product, for an uncovered API, or without a known family', () => {
    const offers = installableOffers(
      catalog([
        version('1.0.0'),
        version('1.1.0', { withdrawn: true }),
        version('1.2.0', { products: { 'other-host': { api: '^1.0.0' } } }),
        version('2.0.0', { products: { [TEST_HOST_ID]: { api: '^2.0.0' } } }),
        version('1.3.0', { families: [{ family: 'video.render', version: 1 }] }),
        version('1.0.5'),
      ]),
      PRODUCT,
      { allowLoopback: false },
    );
    expect(offers).toHaveLength(1);
    expect(offers[0].versions.map((entry) => entry.version)).toEqual(['1.0.5', '1.0.0']);
  });

  it('a connector without an installable version is not offered', () => {
    expect(
      installableOffers(catalog([version('1.0.0', { withdrawn: true })]), PRODUCT, {
        allowLoopback: false,
      }),
    ).toEqual([]);
  });
});

describe('planUpdates: updating official connectors', () => {
  it('proposes the highest strictly greater, non-withdrawn version that serves this product', () => {
    const result = plan(
      catalog([
        version('1.0.0'),
        version('1.0.1'),
        version('1.0.2', { withdrawn: true }),
        version('2.0.0', { products: { [TEST_HOST_ID]: { api: '^2.0.0' } } }),
      ]),
      {
        version: '1.0.0',
      },
    );
    expect(result).toMatchObject({
      kind: 'ok',
      serial: 5,
      actions: [{ kind: 'update', from: '1.0.0', to: { version: '1.0.1' }, ifFails: null }],
    });
  });

  it('nothing for an installed version that is already the highest, or higher than the catalog', () => {
    expect(plan(catalog([version('1.0.0'), version('1.0.1')]), { version: '1.0.1' })).toEqual({
      kind: 'ok',
      serial: 5,
      actions: [],
    });
    expect(plan(catalog([version('1.0.0')]), { version: '1.4.0' })).toEqual({
      kind: 'ok',
      serial: 5,
      actions: [],
    });
  });

  it('a connector absent from the catalog is left untouched', () => {
    const result = planUpdates({
      catalog: catalog([version('1.0.1')]),
      product: PRODUCT,
      installed: [{ pluginId: 'synaplug.other', version: '1.0.0', previousVersion: null }],
      now: NOW,
      lastSerialSeen: 0,
      allowLoopback: false,
    });
    expect(result).toEqual({ kind: 'ok', serial: 5, actions: [] });
  });

  it('serial going backwards or expired catalog: no decision', () => {
    expect(plan(catalog([version('1.0.1')]), { version: '1.0.0' }, 9)).toEqual({
      kind: 'refused',
      reason: 'serial_rollback',
    });
    expect(plan(catalog([version('1.0.1')]), { version: '1.0.0' }, 0, NOW + 100 * DAY)).toEqual({
      kind: 'refused',
      reason: 'expired',
    });
  });

  it('installed version withdrawn: the previous version kept on disk, otherwise disabling', () => {
    const withdrawn = catalog([version('1.0.0'), version('1.0.1', { withdrawn: true })]);
    expect(plan(withdrawn, { version: '1.0.1', previousVersion: '1.0.0' })).toMatchObject({
      actions: [{ kind: 'rollback', pluginId: 'synaplug.fake', withdrawn: '1.0.1', to: '1.0.0' }],
    });
    expect(plan(withdrawn, { version: '1.0.1' })).toMatchObject({
      actions: [{ kind: 'disable', withdrawn: '1.0.1' }],
    });
    // A previous version that is withdrawn too is not safe.
    const both = catalog([
      version('1.0.0', { withdrawn: true }),
      version('1.0.1', { withdrawn: true }),
    ]);
    expect(plan(both, { version: '1.0.1', previousVersion: '1.0.0' })).toMatchObject({
      actions: [{ kind: 'disable' }],
    });
  });

  it('installed version withdrawn with an update available: the update, and the fallback if it fails', () => {
    const result = plan(
      catalog([version('1.0.0'), version('1.0.1', { withdrawn: true }), version('1.0.2')]),
      { version: '1.0.1', previousVersion: '1.0.0' },
    );
    expect(result).toMatchObject({
      actions: [
        { kind: 'update', to: { version: '1.0.2' }, ifFails: { kind: 'rollback', to: '1.0.0' } },
      ],
    });
  });

  it('isWithdrawnInCatalog: a withdrawn version (installation from a package)', () => {
    const c = catalog([version('1.0.0'), version('1.0.1', { withdrawn: true })]);
    expect(isWithdrawnInCatalog(c, 'synaplug.fake', '1.0.1')).toBe(true);
    expect(isWithdrawnInCatalog(c, 'synaplug.fake', '1.0.0')).toBe(false);
    expect(isWithdrawnInCatalog(c, 'synaplug.other', '1.0.1')).toBe(false);
  });
});

describe('catalog: the protocol range decides, then the range of the named product', () => {
  const protocolOnly = (v: string, protocol: string, products?: CatalogVersion['products']) => {
    const entry: CatalogVersion = { ...version(v), protocol };
    if (products === undefined) delete entry.products;
    else entry.products = products;
    return entry;
  };

  it('a version that does not name the host, but whose protocol is covered, is installable', () => {
    const offers = installableOffers(catalog([protocolOnly('1.1.0', '^1.0.0')]), PRODUCT, {
      allowLoopback: false,
    });
    expect(offers[0]?.versions.map((entry) => entry.version)).toEqual(['1.1.0']);
    expect(readCatalog(catalog([protocolOnly('1.1.0', '^1.0.0')]))).toMatchObject({ ok: true });
  });

  it('protocol not covered, or named product out of range: the version is neither offered nor taken as an update', () => {
    const c = catalog([
      version('1.0.0'),
      protocolOnly('1.1.0', '^1.3.0'),
      protocolOnly('1.2.0', '^1.0.0', { [TEST_HOST_ID]: { api: '^2.0.0' } }),
    ]);
    expect(
      installableOffers(c, PRODUCT, { allowLoopback: false })[0]?.versions.map(
        (entry) => entry.version,
      ),
    ).toEqual(['1.0.0']);
    expect(plan(c, { version: '1.0.0' })).toEqual({ kind: 'ok', serial: 5, actions: [] });
  });

  it('an update that targets only the protocol is taken', () => {
    const c = catalog([version('1.0.0'), protocolOnly('1.1.0', '^1.0.0')]);
    expect(plan(c, { version: '1.0.0' })).toMatchObject({
      kind: 'ok',
      actions: [{ kind: 'update', to: { version: '1.1.0' } }],
    });
  });
});
