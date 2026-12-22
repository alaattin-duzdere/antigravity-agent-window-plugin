import { describe, expect, it } from 'vitest';
import * as fs from 'node:fs/promises';
import * as net from 'node:net';
import * as os from 'node:os';
import * as path from 'node:path';
import { IpcClient, IpcServer } from '../src/ipcBridge.js';
import type { IpcMessage } from '../src/types.js';

async function makeTempSocketPath(): Promise<{ dir: string; socketPath: string }> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'agy-ipc-'));
  return { dir, socketPath: path.join(dir, 'bridge.sock') };
}

describe('ipcBridge', () => {
  it('exchanges bidirectional messages between primary server and detached client', async () => {
    const { dir, socketPath } = await makeTempSocketPath();
    const serverReceived: IpcMessage[] = [];
    const clientReceived: IpcMessage[] = [];

    const server = new IpcServer(socketPath, (msg) => {
      serverReceived.push(msg);
    });
    const client = new IpcClient(socketPath, (msg) => {
      clientReceived.push(msg);
    });

    try {
      await server.start();
      await client.connect({ retries: 2, retryDelayMs: 20 });

      expect(server.isClientConnected()).toBe(true);
      expect(client.isConnected()).toBe(true);

      await client.sendAndFlush({
        type: 'detachedReady',
        primaryWorkspacePath: '/tmp/project-a',
      });
      await client.sendAndFlush({
        type: 'openFile',
        uri: 'file:///tmp/project-a/index.ts',
        selection: { startLine: 10, startCharacter: 2, endLine: 10, endCharacter: 8 },
      });
      await server.sendAndFlush({ type: 'dockBack' });

      await new Promise((r) => setTimeout(r, 50));

      expect(serverReceived).toEqual([
        { type: 'detachedReady', primaryWorkspacePath: '/tmp/project-a' },
        {
          type: 'openFile',
          uri: 'file:///tmp/project-a/index.ts',
          selection: { startLine: 10, startCharacter: 2, endLine: 10, endCharacter: 8 },
        },
      ]);
      expect(clientReceived).toEqual([{ type: 'dockBack' }]);
    } finally {
      await client.dispose();
      await server.dispose();
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it('recovers cleanly from a stale socket file left on disk', async () => {
    const { dir, socketPath } = await makeTempSocketPath();

    // Create a stale file at socketPath
    await fs.writeFile(socketPath, '');

    const server = new IpcServer(socketPath, () => {});
    try {
      await server.start();
      const stat = await fs.stat(socketPath);
      expect(stat.isSocket()).toBe(true);
    } finally {
      await server.dispose();
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it('notifies server when client disconnects and handles split frames', async () => {
    const { dir, socketPath } = await makeTempSocketPath();
    const received: IpcMessage[] = [];
    let disconnected = false;

    const server = new IpcServer(
      socketPath,
      (msg) => {
        received.push(msg);
      },
      () => {
        disconnected = true;
      },
    );

    try {
      await server.start();

      // Send a single message split across two TCP/Unix chunks + malformed frame
      await new Promise<void>((resolve, reject) => {
        const raw = net.createConnection({ path: socketPath }, () => {
          const payload = `${JSON.stringify({ type: 'detachedReady', primaryWorkspacePath: '/tmp/p' })}\nnot-json\n`;
          raw.write(payload.slice(0, 15));
          setTimeout(() => {
            raw.write(payload.slice(15));
            raw.end();
          }, 15);
        });
        raw.on('close', () => resolve());
        raw.on('error', reject);
      });

      await new Promise((r) => setTimeout(r, 40));

      expect(received).toEqual([
        { type: 'detachedReady', primaryWorkspacePath: '/tmp/p' },
      ]);
      expect(disconnected).toBe(true);
    } finally {
      await server.dispose();
      await fs.rm(dir, { recursive: true, force: true });
    }
  });
});
