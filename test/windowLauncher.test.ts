import { describe, expect, it } from 'vitest';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  buildCleanLaunchEnv,
  resolveIdeExecutable,
} from '../src/windowLauncher.js';

describe('windowLauncher', () => {
  it('strips ELECTRON_RUN_AS_NODE and VS Code host IPC vars from child env', () => {
    const cleaned = buildCleanLaunchEnv({
      PATH: '/usr/bin',
      DISPLAY: ':0',
      WAYLAND_DISPLAY: 'wayland-0',
      ELECTRON_RUN_AS_NODE: '1',
      VSCODE_IPC_HOOK: '/tmp/hook.sock',
      VSCODE_IPC_HOOK_EXTHOST: '/tmp/exthost.sock',
      VSCODE_PID: '12345',
    });

    expect(cleaned.PATH).toBe('/usr/bin');
    expect(cleaned.WAYLAND_DISPLAY).toBe('wayland-0');
    expect(cleaned.ELECTRON_RUN_AS_NODE).toBeUndefined();
    expect(cleaned.VSCODE_IPC_HOOK).toBeUndefined();
    expect(cleaned.VSCODE_IPC_HOOK_EXTHOST).toBeUndefined();
    expect(cleaned.VSCODE_PID).toBeUndefined();
  });

  it('resolves explicit override executable path when valid', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'agy-launcher-'));
    const fakeBin = path.join(tmpDir, 'antigravity');
    try {
      await fs.writeFile(fakeBin, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
      const resolved = await resolveIdeExecutable(fakeBin);
      expect(resolved).toBe(fakeBin);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('resolves sibling bin/antigravity relative to Electron execPath', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'agy-install-'));
    const electronBin = path.join(tmpDir, 'antigravity');
    const cliWrapper = path.join(tmpDir, 'bin', 'antigravity');
    try {
      await fs.mkdir(path.dirname(cliWrapper), { recursive: true });
      await fs.writeFile(electronBin, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
      await fs.writeFile(cliWrapper, '#!/bin/sh\nexit 0\n', { mode: 0o755 });

      const resolved = await resolveIdeExecutable(undefined, {
        execPath: electronBin,
        env: { PATH: '' },
      });
      expect(resolved).toBe(cliWrapper);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('throws clear error when override path does not exist', async () => {
    await expect(resolveIdeExecutable('/nonexistent/antigravity')).rejects.toThrow(
      /not executable/i,
    );
  });
});
