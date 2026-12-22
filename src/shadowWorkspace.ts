import * as crypto from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import type * as vscode from 'vscode';
import type { ShadowWorkspaceInfo } from './types.js';

const HASH_LENGTH = 16;
const MAX_UNIX_SOCKET_PATH_LENGTH = 100;

export interface ShadowWorkspaceDocument {
  folders: Array<{ path: string }>;
  settings: Record<string, unknown>;
}

/**
 * Normalizes a workspace path into a canonical absolute form so the same
 * project always produces the same hash and socket path.
 */
export function canonicalizeWorkspacePath(workspacePath: string): string {
  return path.resolve(workspacePath);
}

/**
 * Computes a deterministic 16-char hex SHA-256 hash for a workspace path.
 */
export function computeProjectHash(primaryWorkspacePath: string): string {
  const canonical = canonicalizeWorkspacePath(primaryWorkspacePath);
  return crypto.createHash('sha256').update(canonical).digest('hex').slice(0, HASH_LENGTH);
}

/**
 * Resolves the Unix domain socket path for a project hash.
 * Prefers `$XDG_RUNTIME_DIR` (standard on Fedora & CachyOS) when available and
 * within Linux `sun_path` length limits, falling back to `os.tmpdir()`.
 */
export function resolveSocketPath(
  projectHash: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const filename = `agy-detached-${projectHash}.sock`;
  const runtimeDir = env.XDG_RUNTIME_DIR?.trim();

  if (runtimeDir) {
    const candidate = path.join(runtimeDir, filename);
    if (Buffer.byteLength(candidate, 'utf8') <= MAX_UNIX_SOCKET_PATH_LENGTH) {
      return candidate;
    }
  }

  return path.join(os.tmpdir(), filename);
}

/**
 * Computes deterministic shadow `.code-workspace` and Unix socket paths
 * for a given primary workspace path.
 */
export function resolveShadowWorkspace(
  globalStoragePath: string,
  primaryWorkspacePath: string,
  env: NodeJS.ProcessEnv = process.env,
): ShadowWorkspaceInfo {
  const canonicalPrimary = canonicalizeWorkspacePath(primaryWorkspacePath);
  const projectHash = computeProjectHash(canonicalPrimary);
  const workspaceFilePath = path.join(
    globalStoragePath,
    'workspaces',
    `${projectHash}.code-workspace`,
  );
  const socketPath = resolveSocketPath(projectHash, env);

  return {
    primaryWorkspacePath: canonicalPrimary,
    projectHash,
    workspaceFilePath,
    socketPath,
  };
}

/**
 * Builds the `.code-workspace` document for a Detached Agent Window.
 * Only window/resource-scoped settings are included so the Primary Window's
 * global user settings are never altered.
 */
export function buildShadowWorkspaceDocument(
  primaryWorkspacePath: string,
): ShadowWorkspaceDocument {
  const canonicalPrimary = canonicalizeWorkspacePath(primaryWorkspacePath);
  return {
    folders: [{ path: canonicalPrimary }],
    settings: {
      'antigravityDetached.primaryWorkspacePath': canonicalPrimary,
      'workbench.activityBar.location': 'hidden',
      'workbench.statusBar.visible': false,
      'workbench.editor.showTabs': 'none',
      'workbench.startupEditor': 'none',
      'workbench.tips.enabled': false,
      'breadcrumbs.enabled': false,
    },
  };
}

/**
 * Ensures the persistent shadow `.code-workspace` file exists on disk with
 * up-to-date minimal chrome settings. Rewrites only if missing or changed so
 * VS Code preserves window geometry without spurious reloads.
 */
export async function ensureShadowWorkspaceFile(
  info: ShadowWorkspaceInfo,
): Promise<void> {
  const dir = path.dirname(info.workspaceFilePath);
  await fs.mkdir(dir, { recursive: true });

  const desiredContent = `${JSON.stringify(
    buildShadowWorkspaceDocument(info.primaryWorkspacePath),
    null,
    2,
  )}\n`;

  try {
    const existing = await fs.readFile(info.workspaceFilePath, 'utf8');
    if (existing === desiredContent) {
      return;
    }
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code !== 'ENOENT') {
      throw err;
    }
  }

  await fs.writeFile(info.workspaceFilePath, desiredContent, 'utf8');
}

/**
 * Reads the internal role marker from workspace configuration to determine
 * whether the current Antigravity IDE window is a Detached Agent Window.
 */
export function detectPrimaryWorkspaceFromDetached(
  config: Pick<vscode.WorkspaceConfiguration, 'get'>,
): string | undefined {
  const value = config.get<string>('primaryWorkspacePath', '').trim();
  return value.length > 0 ? canonicalizeWorkspacePath(value) : undefined;
}
