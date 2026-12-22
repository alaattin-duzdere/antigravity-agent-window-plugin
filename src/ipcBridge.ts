import * as fs from 'node:fs/promises';
import * as net from 'node:net';
import * as path from 'node:path';
import type { IpcMessage } from './types.js';

export type IpcMessageHandler = (message: IpcMessage) => void | Promise<void>;

const KNOWN_MESSAGE_TYPES = new Set<IpcMessage['type']>([
  'detachedReady',
  'detachedClosing',
  'openFile',
  'primaryClosing',
  'dockBack',
  'focusDetached',
]);

function isValidIpcMessage(value: unknown): value is IpcMessage {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const type = (value as { type?: unknown }).type;
  return typeof type === 'string' && KNOWN_MESSAGE_TYPES.has(type as IpcMessage['type']);
}

function attachLineParser(socket: net.Socket, onMessage: IpcMessageHandler): void {
  let buffer = '';
  socket.setEncoding('utf8');

  socket.on('data', (chunk: string) => {
    buffer += chunk;
    let newlineIndex = buffer.indexOf('\n');
    while (newlineIndex !== -1) {
      const line = buffer.slice(0, newlineIndex).trim();
      buffer = buffer.slice(newlineIndex + 1);

      if (line.length > 0) {
        try {
          const parsed: unknown = JSON.parse(line);
          if (isValidIpcMessage(parsed)) {
            void Promise.resolve(onMessage(parsed)).catch(() => {
              // Swallow handler errors to avoid tearing down IPC socket
            });
          }
        } catch {
          // Ignore malformed JSON frames
        }
      }

      newlineIndex = buffer.indexOf('\n');
    }
  });
}

async function isSocketAlive(socketPath: string, timeoutMs = 250): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const probe = net.createConnection({ path: socketPath });
    let settled = false;

    const finish = (alive: boolean) => {
      if (!settled) {
        settled = true;
        probe.destroy();
        resolve(alive);
      }
    };

    const timer = setTimeout(() => finish(false), timeoutMs);

    probe.once('connect', () => {
      clearTimeout(timer);
      finish(true);
    });

    probe.once('error', () => {
      clearTimeout(timer);
      finish(false);
    });
  });
}

async function safeUnlink(filePath: string): Promise<void> {
  try {
    await fs.unlink(filePath);
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw err;
    }
  }
}

export class IpcServer {
  private server: net.Server | undefined;
  private activeClient: net.Socket | undefined;
  private disposed = false;

  constructor(
    public readonly socketPath: string,
    private readonly onMessage: IpcMessageHandler,
    private readonly onClientDisconnected?: () => void,
  ) {}

  async start(): Promise<void> {
    if (this.server) {
      return;
    }

    await fs.mkdir(path.dirname(this.socketPath), { recursive: true });

    try {
      await fs.access(this.socketPath);
      const alive = await isSocketAlive(this.socketPath);
      if (alive) {
        throw new Error(`IPC socket is already active: ${this.socketPath}`);
      }
      await safeUnlink(this.socketPath);
    } catch (err: unknown) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw err;
      }
    }

    const server = net.createServer((socket) => {
      if (this.activeClient && this.activeClient !== socket) {
        this.activeClient.destroy();
      }
      this.activeClient = socket;

      attachLineParser(socket, this.onMessage);

      socket.on('error', () => {
        // Handled cleanly on close
      });

      socket.on('close', () => {
        if (this.activeClient === socket) {
          this.activeClient = undefined;
          if (!this.disposed) {
            this.onClientDisconnected?.();
          }
        }
      });
    });

    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(this.socketPath, () => {
        server.off('error', reject);
        resolve();
      });
    });

    try {
      await fs.chmod(this.socketPath, 0o600);
    } catch {
      // Best-effort permission hardening
    }

    this.server = server;
  }

  send(message: IpcMessage): boolean {
    if (!this.activeClient || this.activeClient.destroyed || !this.activeClient.writable) {
      return false;
    }
    this.activeClient.write(`${JSON.stringify(message)}\n`);
    return true;
  }

  async sendAndFlush(message: IpcMessage): Promise<boolean> {
    const client = this.activeClient;
    if (!client || client.destroyed || !client.writable) {
      return false;
    }
    return new Promise<boolean>((resolve) => {
      client.write(`${JSON.stringify(message)}\n`, (err) => {
        resolve(!err);
      });
    });
  }

  isClientConnected(): boolean {
    return Boolean(this.activeClient && !this.activeClient.destroyed && this.activeClient.writable);
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    if (this.activeClient) {
      this.activeClient.end();
      this.activeClient.destroy();
      this.activeClient = undefined;
    }

    const server = this.server;
    this.server = undefined;
    if (server) {
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
    }

    await safeUnlink(this.socketPath);
  }
}

export interface IpcConnectOptions {
  retries?: number;
  retryDelayMs?: number;
}

export class IpcClient {
  private socket: net.Socket | undefined;

  constructor(
    public readonly socketPath: string,
    private readonly onMessage: IpcMessageHandler,
    private readonly onDisconnected?: () => void,
  ) {}

  async connect(options: IpcConnectOptions = {}): Promise<void> {
    const retries = options.retries ?? 15;
    const retryDelayMs = options.retryDelayMs ?? 200;

    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        await this.connectOnce();
        return;
      } catch (err) {
        lastError = err;
        if (attempt < retries) {
          await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
        }
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error(`Failed to connect to IPC socket: ${this.socketPath}`);
  }

  private connectOnce(): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const socket = net.createConnection({ path: this.socketPath });

      const onErrorBeforeConnect = (err: Error) => {
        socket.destroy();
        reject(err);
      };

      socket.once('error', onErrorBeforeConnect);
      socket.once('connect', () => {
        socket.off('error', onErrorBeforeConnect);
        this.socket = socket;

        attachLineParser(socket, this.onMessage);

        socket.on('error', () => {
          // Handled on close
        });

        socket.on('close', () => {
          if (this.socket === socket) {
            this.socket = undefined;
            this.onDisconnected?.();
          }
        });

        resolve();
      });
    });
  }

  send(message: IpcMessage): boolean {
    if (!this.socket || this.socket.destroyed || !this.socket.writable) {
      return false;
    }
    this.socket.write(`${JSON.stringify(message)}\n`);
    return true;
  }

  async sendAndFlush(message: IpcMessage): Promise<boolean> {
    const socket = this.socket;
    if (!socket || socket.destroyed || !socket.writable) {
      return false;
    }
    return new Promise<boolean>((resolve) => {
      socket.write(`${JSON.stringify(message)}\n`, (err) => {
        resolve(!err);
      });
    });
  }

  isConnected(): boolean {
    return Boolean(this.socket && !this.socket.destroyed && this.socket.writable);
  }

  async dispose(): Promise<void> {
    const socket = this.socket;
    this.socket = undefined;
    if (socket) {
      socket.end();
      socket.destroy();
    }
  }
}
