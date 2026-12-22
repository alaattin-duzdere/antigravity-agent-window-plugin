import * as vscode from 'vscode';
import {
  closeAgentSidebar,
  openAgentSidebar,
  showDiscoveredAgentCommands,
} from './agentCommands.js';
import { IpcServer } from './ipcBridge.js';
import { ensureShadowWorkspaceFile, resolveShadowWorkspace } from './shadowWorkspace.js';
import type { IpcMessage, ShadowWorkspaceInfo } from './types.js';
import { launchDetachedWindow, resolveIdeExecutable } from './windowLauncher.js';

let ipcServer: IpcServer | undefined;
let shadowInfo: ShadowWorkspaceInfo | undefined;
let isPoppedOut = false;
let isShuttingDown = false;
let outputLog: vscode.OutputChannel | undefined;
let statusBarItem: vscode.StatusBarItem | undefined;

function updateStatusBarItem(): void {
  if (!statusBarItem) {
    return;
  }
  if (isPoppedOut) {
    statusBarItem.text = '$(layout-sidebar-right) Dock Agent';
    statusBarItem.tooltip = 'Dock Antigravity Agent back into sidebar (Ctrl+Alt+E)';
  } else {
    statusBarItem.text = '$(empty-window) Pop Out Agent';
    statusBarItem.tooltip = 'Open Antigravity Agent in a separate window (Ctrl+Alt+E)';
  }
}

async function setPoppedOutState(value: boolean): Promise<void> {
  isPoppedOut = value;
  updateStatusBarItem();
  await vscode.commands.executeCommand('setContext', 'antigravityDetached.isPoppedOut', value);
}

async function handleDetachedClosed(): Promise<void> {
  if (isShuttingDown || !isPoppedOut) {
    return;
  }
  await setPoppedOutState(false);
  await openAgentSidebar();
}

async function openForwardedFile(
  uriString: string,
  selection?: {
    startLine: number;
    startCharacter: number;
    endLine: number;
    endCharacter: number;
  },
): Promise<void> {
  try {
    const uri = vscode.Uri.parse(uriString);
    const doc = await vscode.workspace.openTextDocument(uri);
    const range = selection
      ? new vscode.Range(
          new vscode.Position(selection.startLine, selection.startCharacter),
          new vscode.Position(selection.endLine, selection.endCharacter),
        )
      : undefined;

    await vscode.window.showTextDocument(doc, {
      preview: false,
      preserveFocus: false,
      selection: range,
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    outputLog?.appendLine(`[Primary] Failed to open forwarded file ${uriString}: ${detail}`);
  }
}

async function handleDetachedMessage(message: IpcMessage): Promise<void> {
  switch (message.type) {
    case 'detachedReady':
      await setPoppedOutState(true);
      await closeAgentSidebar();
      break;
    case 'detachedClosing':
      await handleDetachedClosed();
      break;
    case 'openFile':
      await openForwardedFile(message.uri, message.selection);
      break;
    default:
      break;
  }
}

function getPrimaryWorkspaceFolderPath(): string | undefined {
  const folder = vscode.workspace.workspaceFolders?.[0];
  return folder?.uri.fsPath;
}

async function ensureServerStarted(
  context: vscode.ExtensionContext,
): Promise<ShadowWorkspaceInfo | undefined> {
  const primaryPath = getPrimaryWorkspaceFolderPath();
  if (!primaryPath) {
    void vscode.window.showInformationMessage(
      'Open a folder or workspace first to pop out the Antigravity Agent window.',
    );
    return undefined;
  }

  const info = resolveShadowWorkspace(context.globalStorageUri.fsPath, primaryPath);
  shadowInfo = info;

  await ensureShadowWorkspaceFile(info);

  if (!ipcServer) {
    const server = new IpcServer(
      info.socketPath,
      (msg) => handleDetachedMessage(msg),
      () => {
        void handleDetachedClosed();
      },
    );
    await server.start();
    ipcServer = server;
  }

  return info;
}

async function popOut(context: vscode.ExtensionContext): Promise<void> {
  try {
    const info = await ensureServerStarted(context);
    if (!info) {
      return;
    }

    const config = vscode.workspace.getConfiguration('antigravityDetached');
    const overrideExe = config.get<string>('ideExecutablePath', '').trim();
    const executablePath = await resolveIdeExecutable(overrideExe || undefined);

    if (ipcServer?.isClientConnected()) {
      ipcServer.send({ type: 'focusDetached' });
      await launchDetachedWindow(executablePath, info.workspaceFilePath, 'focus');
      return;
    }

    await launchDetachedWindow(executablePath, info.workspaceFilePath, 'new-window');
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    outputLog?.appendLine(`[Primary] Pop Out failed: ${detail}`);
    void vscode.window.showErrorMessage(`Failed to pop out Antigravity Agent window: ${detail}`);
  }
}

async function dockBack(): Promise<void> {
  if (ipcServer?.isClientConnected()) {
    await ipcServer.sendAndFlush({ type: 'dockBack' });
  }
  await setPoppedOutState(false);
  await openAgentSidebar();
}

async function toggle(context: vscode.ExtensionContext): Promise<void> {
  if (isPoppedOut || ipcServer?.isClientConnected()) {
    await dockBack();
  } else {
    await popOut(context);
  }
}

export async function activatePrimaryMode(
  context: vscode.ExtensionContext,
  outputChannel: vscode.OutputChannel,
): Promise<void> {
  outputLog = outputChannel;
  isShuttingDown = false;

  statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBarItem.command = 'antigravityDetached.toggle';
  statusBarItem.show();

  await setPoppedOutState(false);

  context.subscriptions.push(
    statusBarItem,
    vscode.commands.registerCommand('antigravityDetached.toggle', () => toggle(context)),
    vscode.commands.registerCommand('antigravityDetached.popOut', () => popOut(context)),
    vscode.commands.registerCommand('antigravityDetached.dockBack', () => dockBack()),
    vscode.commands.registerCommand('antigravityDetached.discoverCommands', async () => {
      await showDiscoveredAgentCommands(outputChannel);
    }),
  );
}

export async function deactivatePrimaryMode(): Promise<void> {
  isShuttingDown = true;
  statusBarItem = undefined;
  const server = ipcServer;
  ipcServer = undefined;
  shadowInfo = undefined;

  if (server) {
    if (server.isClientConnected()) {
      await server.sendAndFlush({ type: 'primaryClosing' });
    }
    await server.dispose();
  }
}

export function getActiveShadowInfo(): ShadowWorkspaceInfo | undefined {
  return shadowInfo;
}
