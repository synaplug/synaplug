import { describe, expect, it } from 'vitest';
import { classifyRpcMessage, isNewerVersion, rangeCovers, readManifest } from '../src/index.js';
import { TEST_HOST, TEST_HOST_ID } from './support/testHost.js';

export function validManifest(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    format: 'synaplug/1',
    id: 'acme.llm',
    version: '1.0.0',
    publisher: { id: 'acme', name: 'Acme' },
    name: { en: 'Acme LLM' },
    products: { [TEST_HOST_ID]: { api: '^1.0.0' }, 'other-host': { api: '^1.0.0' } },
    entry: { runtime: 'node', main: 'dist/main.js' },
    capabilities: [{ family: 'ai.chat', version: 1, features: ['tools', 'streaming'] }],
    connection: {
      multiple: false,
      fields: [{ id: 'apiKey', type: 'secret', required: true, label: { en: 'API key' } }],
    },
    permissions: { network: ['https://api.example.org'], oauth: false, storage: true },
    files: [{ path: 'dist/main.js', sha256: 'a'.repeat(64), size: 10 }],
    ...overrides,
  };
}

describe('readManifest', () => {
  it('accepts a manifest that serves the host', () => {
    const verdict = readManifest(validManifest(), TEST_HOST);
    expect(verdict).toMatchObject({ ok: true, families: [{ family: 'ai.chat', version: 1 }] });
  });

  it('refuses an unknown field (strict schema)', () => {
    expect(readManifest(validManifest({ extra: true }), TEST_HOST)).toMatchObject({
      ok: false,
      refusal: { reason: 'invalid' },
    });
  });

  it('refuses a connector that does not list the host, or whose range does not cover the API', () => {
    expect(
      readManifest(validManifest({ products: { 'other-host': { api: '^1.0.0' } } }), TEST_HOST),
    ).toMatchObject({
      ok: false,
      refusal: { reason: 'product_not_listed' },
    });
    expect(
      readManifest(validManifest({ products: { [TEST_HOST_ID]: { api: '^2.0.0' } } }), TEST_HOST),
    ).toMatchObject({
      ok: false,
      refusal: { reason: 'api_not_covered', wanted: '^2.0.0', api: '1.0.0' },
    });
  });

  it('ignores an unknown family, refuses a connector without any known family', () => {
    const mixed = readManifest(
      validManifest({
        capabilities: [
          { family: 'ai.chat', version: 1 },
          { family: 'design.mockup', version: 9 },
        ],
      }),
      TEST_HOST,
    );
    expect(mixed).toMatchObject({ ok: true, families: [{ family: 'ai.chat', version: 1 }] });
    expect(
      readManifest(
        validManifest({ capabilities: [{ family: 'design.mockup', version: 1 }] }),
        TEST_HOST,
      ),
    ).toMatchObject({
      ok: true,
      families: [{ family: 'design.mockup', version: 1 }],
    });
    expect(
      readManifest(
        validManifest({ capabilities: [{ family: 'video.render', version: 1 }] }),
        TEST_HOST,
      ),
    ).toMatchObject({
      ok: false,
      refusal: { reason: 'no_known_family' },
    });
  });

  it('refuses a malicious path, a case-insensitive duplicate and an unlisted entry point', () => {
    for (const bad of ['../x.js', '/abs.js', 'a\\b.js', 'a//b.js', './a.js']) {
      expect(
        readManifest(validManifest({ entry: { runtime: 'node', main: bad } }), TEST_HOST).ok,
        bad,
      ).toBe(false);
    }
    expect(
      readManifest(
        validManifest({
          files: [
            { path: 'dist/main.js', sha256: 'a'.repeat(64), size: 1 },
            { path: 'DIST/main.js', sha256: 'b'.repeat(64), size: 1 },
          ],
        }),
        TEST_HOST,
      ),
    ).toMatchObject({ ok: false, refusal: { reason: 'duplicate_file' } });
    expect(
      readManifest(
        validManifest({ files: [{ path: 'other.js', sha256: 'a'.repeat(64), size: 1 }] }),
        TEST_HOST,
      ),
    ).toMatchObject({ ok: false, refusal: { reason: 'entry_not_listed' } });
  });

  it('refuses a runtime other than node', () => {
    expect(
      readManifest(validManifest({ entry: { runtime: 'python', main: 'dist/main.js' } }), TEST_HOST)
        .ok,
    ).toBe(false);
  });
});

describe('version ranges', () => {
  it('caret, tilde, >= and exact', () => {
    expect(rangeCovers('^1.0.0', '1.4.2')).toBe(true);
    expect(rangeCovers('^1.2.0', '1.1.9')).toBe(false);
    expect(rangeCovers('^1.0.0', '2.0.0')).toBe(false);
    expect(rangeCovers('^0.3.0', '0.3.9')).toBe(true);
    expect(rangeCovers('^0.3.0', '0.4.0')).toBe(false);
    expect(rangeCovers('~1.2.0', '1.2.7')).toBe(true);
    expect(rangeCovers('~1.2.0', '1.3.0')).toBe(false);
    expect(rangeCovers('>=1.0.0', '7.0.0')).toBe(true);
    expect(rangeCovers('1.0.0', '1.0.0')).toBe(true);
    expect(rangeCovers('1.0.0', '1.0.1')).toBe(false);
    expect(rangeCovers('garbage', '1.0.0')).toBe(false);
    expect(isNewerVersion('1.0.1', '1.0.0')).toBe(true);
    expect(isNewerVersion('1.0.0', '1.0.0')).toBe(false);
  });
});

describe('classifyRpcMessage', () => {
  it('classifies requests, notifications and responses, and rejects anything else', () => {
    expect(classifyRpcMessage({ jsonrpc: '2.0', id: 1, method: 'ai.chat', params: {} })?.kind).toBe(
      'request',
    );
    expect(classifyRpcMessage({ jsonrpc: '2.0', method: 'ai.delta' })?.kind).toBe('notification');
    expect(classifyRpcMessage({ jsonrpc: '2.0', id: 1, result: null })?.kind).toBe('success');
    expect(
      classifyRpcMessage({ jsonrpc: '2.0', id: 1, error: { code: -1, message: 'x' } })?.kind,
    ).toBe('failure');
    expect(classifyRpcMessage({ jsonrpc: '1.0', id: 1, result: 1 })).toBeNull();
    expect(classifyRpcMessage('text')).toBeNull();
    expect(classifyRpcMessage([1])).toBeNull();
  });
});

describe('readManifest: the protocol range decides', () => {
  const withoutProducts = (extra: Record<string, unknown> = {}) => {
    const manifest = validManifest({ protocol: '^1.0.0', ...extra });
    delete manifest.products;
    return manifest;
  };

  it('a manifest that names no host but targets the protocol serves any host of the protocol', () => {
    expect(readManifest(withoutProducts(), TEST_HOST)).toMatchObject({ ok: true });
    const otherHost = { id: 'other-host', api: '3.0.0', families: { 'ai.chat': 1 } };
    expect(readManifest(withoutProducts(), otherHost)).toMatchObject({ ok: true });
  });

  it('an unlisted host is not a refusal; a listed host narrows the range', () => {
    expect(
      readManifest(
        validManifest({ protocol: '^1.0.0', products: { 'other-host': { api: '^1.0.0' } } }),
        TEST_HOST,
      ),
    ).toMatchObject({ ok: true });
    expect(
      readManifest(
        validManifest({ protocol: '^1.0.0', products: { [TEST_HOST_ID]: { api: '^2.0.0' } } }),
        TEST_HOST,
      ),
    ).toMatchObject({
      ok: false,
      refusal: { reason: 'api_not_covered', wanted: '^2.0.0', api: '1.0.0' },
    });
  });

  it('a protocol range that does not cover the one served is refused, even if the host is listed', () => {
    expect(readManifest(validManifest({ protocol: '^1.3.0' }), TEST_HOST)).toMatchObject({
      ok: false,
      refusal: { reason: 'protocol_not_covered', wanted: '^1.3.0', protocol: '1.2.0' },
    });
    expect(readManifest(withoutProducts({ protocol: '^2.0.0' }), TEST_HOST)).toMatchObject({
      ok: false,
      refusal: { reason: 'protocol_not_covered' },
    });
    // A host that serves an earlier version refuses a connector that requires a later one.
    for (const [range, protocol] of [
      ['^1.1.0', '1.0.0'],
      ['^1.2.0', '1.1.0'],
    ])
      expect(
        readManifest(withoutProducts({ protocol: range }), {
          id: TEST_HOST_ID,
          api: '1.0.0',
          families: { 'ai.chat': 1 },
          protocol,
        }),
      ).toMatchObject({ ok: false, refusal: { reason: 'protocol_not_covered' } });
  });

  it('without `protocol`, the v1.0 rule holds: the host must be listed', () => {
    const manifest = validManifest();
    delete manifest.products;
    expect(readManifest(manifest, TEST_HOST)).toMatchObject({
      ok: false,
      refusal: { reason: 'product_not_listed' },
    });
    expect(readManifest(validManifest(), TEST_HOST)).toMatchObject({ ok: true });
  });

  it('no host exclusion list', () => {
    expect(
      readManifest(withoutProducts({ hosts: { exclude: [TEST_HOST_ID] } }), TEST_HOST),
    ).toMatchObject({ ok: false, refusal: { reason: 'invalid' } });
  });
});
