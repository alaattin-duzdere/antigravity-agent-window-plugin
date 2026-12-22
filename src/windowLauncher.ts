import { spawn } from 'node:child_process';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';

const ENV_VARS_TO_STRIP = [
  'ELECTRON_RUN_AS_NODE',
  'VSCODE_IPC_HOOK',
  'VSCODE_IPC_HOOK_EXTHOST',
  'VSCODE_CWD',
  'VSCODE_NLS_CONFIG',
  'VSCODE_PID',
  'VSCODE_HANDLES_UNCAUGHT_ERRORS',
];

const LINUX_FALLBACK_PATHS = [
  '/usr/bin/antigravity',
  '/usr/local/bin/antigravity',
  '/opt/antigravity/bin/antigravity',
  '/opt/antigravity/antigravity',
  '/usr/share/antigravity/bin/antigravity',
  '/usr/share/antigravity/antigravity',
  '/usr/lib/antigravity/bin/antigravity',
  '/usr/lib/antigravity/antigravity',
];

async function isExecutableFile(candidate: string): Promise<boolean> {
  try {
    const stat = await fs.stat(candidate);
    if (!stat.isFile()) {
      return false;
    }
    await fs.access(candidate, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

async function findInPath(binaryName: string, env: NodeJS.ProcessEnv): Promise<string | undefined> {
  const pathVar = env.PATH ?? '';
  for (const dir of pathVar.split(path.delimiter)) {
    if (!dir) {
      continue;
    }
    const full = path.join(dir, binaryName);
    if (await isExecutableFile(full)) {
      return full;
    }
  }
  return undefined;
}

/**
 * Builds a clean child environment for launching a fresh Antigravity IDE GUI window
 * from inside the VS Code Extension Host (which runs with ELECTRON_RUN_AS_NODE=1).
 */
export function buildCleanLaunchEnv(
  baseEnv: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  const cleaned: NodeJS.ProcessEnv = { ...baseEnv };
  for (const key of ENV_VARS_TO_STRIP) {
    delete cleaned[key];
  }
  return cleaned;
}

/**
 * Resolves the Antigravity IDE executable on Linux (Fedora / CachyOS).
 * Order of precedence:
 * 1. Explicit user setting override
 * 2. Sibling CLI wrapper (`bin/<name>`) relative to `process.execPath`
 * 3. `antigravity` in `$PATH`
 * 4. Standard Fedora / Arch / CachyOS installation paths
 * 5. `process.execPath` itself (when it looks like an IDE Electron binary, not plain `node`)
 */
export async function resolveIdeExecutable(
  overridePath?: string,
  options: {
    execPath?: string;
    env?: NodeJS.ProcessEnv;
  } = {},
): Promise<string> {
  const trimmedOverride = overridePath?.trim();
  if (trimmedOverride) {
    if (await isExecutableFile(trimmedOverride)) {
      return trimmedOverride;
    }
    throw new Error(
      `Configured antigravityDetached.ideExecutablePath is not executable: ${trimmedOverride}`,
    );
  }

  const execPath = options.execPath ?? process.execPath;
  const env = options.env ?? process.env;

  if (execPath) {
    const execDir = path.dirname(execPath);
    const baseName = path.basename(execPath);
    const isPlainNode = baseName === 'node' || baseName.startsWith('node-');

    if (!isPlainNode) {
      // Standard VS Code / Antigravity Linux layout: <dir>/bin/<appName>
      const cliCandidates = [
        path.join(execDir, 'bin', 'antigravity'),
        path.join(execDir, 'bin', baseName),
        path.join(execDir, '..', 'bin', 'antigravity'),
      ];
      for (const candidate of cliCandidates) {
        if (await isExecutableFile(candidate)) {
          return candidate;
        }
      }
    }
  }

  const fromPath = await findInPath('antigravity', env);
  if (fromPath) {
    return fromPath;
  }

  for (const candidate of LINUX_FALLBACK_PATHS) {
    if (await isExecutableFile(candidate)) {
      return candidate;
    }
  }

  if (execPath && path.basename(execPath) !== 'node' && (await isExecutableFile(execPath))) {
    return execPath;
  }

  throw new Error(
    'Could not locate Antigravity IDE executable. Set "antigravityDetached.ideExecutablePath" in settings.',
  );
}

/**
 * Spawns Antigravity IDE for the shadow `.code-workspace` file.
 * - `mode: 'new-window'` launches a new independent OS window.
 * - `mode: 'focus'` asks Antigravity IDE's single-instance router to focus the existing window.
 */
export async function launchDetachedWindow(
  executablePath: string,
  shadowWorkspacePath: string,
  mode: 'new-window' | 'focus' = 'new-window',
): Promise<void> {
  const args =
    mode === 'new-window'
      ? ['--new-window', shadowWorkspacePath]
      : [shadowWorkspacePath];

  await new Promise<void>((resolve, reject) => {
    const child = spawn(executablePath, args, {
      detached: true,
      stdio: 'ignore',
      env: buildCleanLaunchEnv(),
    });

    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });
}
