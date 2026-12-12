export interface PluginWire {
  send(message: unknown): void;
  onMessage(listener: (message: unknown) => void): void;
}

interface ParentPortLike {
  on(event: 'message', listener: (event: { data: unknown; ports: PortLike[] }) => void): void;
}
interface PortLike {
  on(event: 'message', listener: (event: { data: unknown }) => void): void;
  postMessage(message: unknown): void;
  start(): void;
}

export const PORT_HANDSHAKE = 'synaplug:port';

export function connectWire(): Promise<PluginWire> {
  const parentPort = (process as unknown as { parentPort?: ParentPortLike }).parentPort;
  if (parentPort) {
    return new Promise((resolve) => {
      let connected = false;
      parentPort.on('message', (event) => {
        if (connected) return;
        const data = event.data as { type?: unknown } | null;
        const port = event.ports?.[0];
        if (!data || data.type !== PORT_HANDSHAKE || !port) return;
        connected = true;
        port.start();
        resolve({
          send: (message) => port.postMessage(message),
          onMessage: (listener) => port.on('message', (e) => listener(e.data)),
        });
      });
    });
  }
  if (typeof process.send === 'function') {
    process.once('disconnect', () => process.exit(0));
    return Promise.resolve({
      send: (message) => {
        process.send?.(message as never);
      },
      onMessage: (listener) => {
        process.on('message', (message) => listener(message));
      },
    });
  }
  return Promise.reject(new Error('Expected a host IPC channel or an explicit wire.'));
}

/** Detect active filesystem restrictions even when the host grants child processes. */
export function permissionActive(): boolean {
  const permission = (
    process as unknown as { permission?: { has(scope: string, reference?: string): boolean } }
  ).permission;
  if (!permission || typeof permission.has !== 'function') return false;
  try {
    return permission.has('fs.write', '/') === false;
  } catch {
    return false;
  }
}
