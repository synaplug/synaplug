const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);
const NETWORK_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:', 'ws:', 'wss:']);

export interface NetNote {
  api: 'fetch';
  method: string;
  url: string;
  allowed: boolean;
}

export function isLoopbackAddress(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (!NETWORK_PROTOCOLS.has(url.protocol)) return true;
  return LOOPBACK_HOSTS.has(url.hostname.toLowerCase());
}

function addressOf(input: unknown): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  const url = (input as { url?: unknown } | null)?.url;
  return typeof url === 'string' ? url : String(input);
}

function methodOf(input: unknown, init: unknown): string {
  const fromInit = (init as { method?: unknown } | undefined)?.method;
  if (typeof fromInit === 'string') return fromInit.toUpperCase().slice(0, 16);
  const fromInput = (input as { method?: unknown } | null)?.method;
  return typeof fromInput === 'string' ? fromInput.toUpperCase().slice(0, 16) : 'GET';
}

export function installNetGuard(
  target: { fetch?: typeof fetch },
  note: (entry: NetNote) => void,
): void {
  const original = target.fetch;
  if (typeof original !== 'function') return;
  target.fetch = ((input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    const url = addressOf(input);
    const allowed = isLoopbackAddress(url);
    try {
      note({
        api: 'fetch',
        method: methodOf(input, init),
        url: new URL(url).origin.slice(0, 2048),
        allowed,
      });
    } catch {
      // A test reporter must not change the result of a request.
    }
    if (!allowed)
      return Promise.reject(new TypeError(`Only loopback requests are enabled in this test.`));
    return original(input, { ...init, redirect: 'error' });
  }) as typeof fetch;
}
