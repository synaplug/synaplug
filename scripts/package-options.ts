import { parseArgs } from 'node:util';

const libraries = ['protocol', 'sdk', 'host'];

export function packageOptions(args: string[]) {
  const { values } = parseArgs({
    args,
    options: {
      package: { type: 'string', multiple: true },
      tarball: { type: 'string', multiple: true },
      release: { type: 'boolean', multiple: true },
    },
  });
  if (Object.values(values).some((items) => items.length > 1))
    throw new Error('Specify each option only once.');

  const library = values.package?.[0];
  const tarball = values.tarball?.[0];
  if (library !== undefined && !libraries.includes(library))
    throw new Error('Expected protocol, sdk or host.');
  if (tarball === '') throw new Error('Expected an archive path.');

  // A tarball without a selector historically meant the protocol archive.
  const selected = library === undefined && tarball !== undefined ? 'protocol' : library;
  return {
    libraries: selected === undefined ? libraries : [selected],
    tarball,
    release: values.release?.[0] ?? false,
  };
}
