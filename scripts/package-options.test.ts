import assert from 'node:assert/strict';
import { test } from 'node:test';
import { packageOptions } from './package-options.ts';

test('check every library by default and preserve the original protocol invocation', () => {
  assert.deepEqual(packageOptions([]).libraries, ['protocol', 'sdk', 'host']);
  assert.deepEqual(packageOptions(['--tarball', 'package.tgz']).libraries, ['protocol']);
});

test('check one release archive against the selected package, regardless of its filename', () => {
  for (const library of ['protocol', 'sdk', 'host']) {
    assert.deepEqual(packageOptions(['--release', '--package', library, '--tarball', 'file.tgz']), {
      libraries: [library],
      tarball: 'file.tgz',
      release: true,
    });
  }
});

test('reject invalid, missing or ambiguous release options', () => {
  for (const args of [
    ['--package', '../host'],
    ['--package'],
    ['--package', 'sdk', '--package', 'host'],
    ['--tarball', 'one', '--tarball', 'two'],
    ['--tarball', '--release'],
    ['--tarball='],
    ['--releas'],
    ['host'],
  ])
    assert.throws(() => packageOptions(args), args.join(' '));
});
