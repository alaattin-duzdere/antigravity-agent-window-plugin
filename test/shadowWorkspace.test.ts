import { describe, expect, it } from 'vitest';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  buildShadowWorkspaceDocument,
  canonicalizeWorkspacePath,
  computeProjectHash,
  detectPrimaryWorkspaceFromDetached,
  ensureShadowWorkspaceFile,
  resolveShadowWorkspace,
  resolveSocketPath,
} from '../src/shadowWorkspace.js';

describe('shadowWorkspace', () => {
  it('produces deterministic 16-char hashes independent of trailing slashes', () => {
    const h1 = computeProjectHash('/home/user/projects/demo');
    const h2 = computeProjectHash('/home/user/projects/demo/');
    const h3 = computeProjectHash('/home/user/projects/other');

    expect(h1).toHaveLength(16);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
  });

  it('prefers XDG_RUNTIME_DIR for Unix sockets when short enough', () => {
    const hash = '0123456789abcdef';
    const sock = resolveSocketPath(hash, { XDG_RUNTIME_DIR: '/run/user/1000' });
    expect(sock).toBe('/run/user/1000/agy-detached-0123456789abcdef.sock');
  });

  it('falls back to os.tmpdir() when XDG_RUNTIME_DIR is absent or too long', () => {
    const hash = '0123456789abcdef';
    const noXdg = resolveSocketPath(hash, {});
    expect(noXdg).toBe(path.join(os.tmpdir(), `agy-detached-${hash}.sock`));

    const longDir = `/${'a'.repeat(90)}`;
    const tooLong = resolveSocketPath(hash, { XDG_RUNTIME_DIR: longDir });
    expect(tooLong).toBe(path.join(os.tmpdir(), `agy-detached-${hash}.sock`));
  });

  it('builds minimal chrome workspace document with role marker and no custom window title', () => {
    const doc = buildShadowWorkspaceDocument('/tmp/my-project/');
    expect(doc.folders).toEqual([{ path: canonicalizeWorkspacePath('/tmp/my-project') }]);
    expect(doc.settings['antigravityDetached.primaryWorkspacePath']).toBe(
      canonicalizeWorkspacePath('/tmp/my-project'),
    );
    expect(doc.settings['workbench.activityBar.location']).toBe('hidden');
    expect(doc.settings['workbench.statusBar.visible']).toBe(false);
    expect(doc.settings['workbench.editor.showTabs']).toBe('none');
    expect(doc.settings['window.title']).toBeUndefined();
  });

  it('writes shadow .code-workspace file idempotently', async () => {
    const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'agy-shadow-test-'));
    try {
      const info = resolveShadowWorkspace(tmpRoot, '/tmp/sample-repo', {
        XDG_RUNTIME_DIR: '/run/user/1000',
      });

      await ensureShadowWorkspaceFile(info);
      const stat1 = await fs.stat(info.workspaceFilePath);
      const raw = await fs.readFile(info.workspaceFilePath, 'utf8');
      const parsed = JSON.parse(raw);

      expect(parsed.folders).toEqual([{ path: '/tmp/sample-repo' }]);
      expect(parsed.settings['antigravityDetached.primaryWorkspacePath']).toBe('/tmp/sample-repo');

      // Second call should be a no-op (mtime unchanged)
      await new Promise((r) => setTimeout(r, 20));
      await ensureShadowWorkspaceFile(info);
      const stat2 = await fs.stat(info.workspaceFilePath);
      expect(stat2.mtimeMs).toBe(stat1.mtimeMs);
    } finally {
      await fs.rm(tmpRoot, { recursive: true, force: true });
    }
  });

  it('detects primary workspace path from detached config marker', () => {
    const detachedConfig = {
      get: <T>(_key: string, defaultValue: T) => '/tmp/demo/' as unknown as T,
    };
    const primaryConfig = {
      get: <T>(_key: string, defaultValue: T) => defaultValue,
    };

    expect(detectPrimaryWorkspaceFromDetached(detachedConfig)).toBe('/tmp/demo');
    expect(detectPrimaryWorkspaceFromDetached(primaryConfig)).toBeUndefined();
  });
});
