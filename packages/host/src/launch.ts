import { fork } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { hasPathMetacharacter } from '@synaplug/protocol';

// Use a single process listener even when an application opens many sessions.
const children = new Set<() => void>();
function stopAll() {
  for (const kill of children) kill();
}

// A connector gets a fresh read-only package tree and a separate scratch directory.
// The host never reopens an archive or resolves paths from the permission preview.
export function launch(
  files: ReadonlyMap<string, Buffer>,
  entry: string,
  locale: string,
  network: boolean,
) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'synaplug-'));
  const cleanup = () => rmSync(root, { recursive: true, force: true, maxRetries: 3 });
  try {
    if (hasPathMetacharacter(root)) throw new Error('Unsupported temporary path');
    const code = join(root, 'package');
    const data = join(root, 'data');
    mkdirSync(data);
    for (const [name, bytes] of files) {
      const file = join(code, name);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, bytes, { flag: 'wx', mode: 0o400 });
    }
    const execArgv = [
      '--permission',
      '--allow-fs-read=' + code,
      '--allow-fs-read=' + data,
      '--allow-fs-write=' + data,
    ];
    if (network && process.allowedNodeEnvironmentFlags.has('--allow-net'))
      execArgv.push('--allow-net');
    const child = fork(join(code, entry), [], {
      cwd: data,
      execArgv,
      env: { SYNAPLUG_DIR: code, SYNAPLUG_DATA_DIR: data, SYNAPLUG_LOCALE: locale },
      serialization: 'advanced',
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    });
    const kill = () => {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    };
    if (!children.size) process.once('exit', stopAll);
    children.add(kill);
    const closed = new Promise<void>((resolve, reject) => {
      child.once('close', () => {
        children.delete(kill);
        if (!children.size) process.off('exit', stopAll);
        try {
          cleanup();
          resolve();
        } catch (error) {
          reject(error);
        }
      });
    });
    // Consumers can still observe cleanup failures by awaiting closed or stop().
    void closed.catch(() => undefined);
    return { child, kill, closed };
  } catch (error) {
    cleanup();
    throw error;
  }
}
