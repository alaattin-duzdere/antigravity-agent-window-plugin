import * as vscode from 'vscode';
import {
  applyPureAgentChrome,
  focusAgentPanel,
  showDiscoveredAgentCommands,
} from './agentCommands.js';
import { IpcClient } from './ipcBridge.js';
import { resolveShadowWorkspace } from './shadowWorkspace.js';
import type { FileSelection, IpcMessage } from './types.js';

let ipcClient: IpcClient | undefined;
let activePrimaryWorkspacePath: string | undefined;
let closedByPrimary = false;
let isForwardingFile = false;

function extractSelection(editor: vscode.TextEditor): FileSelection | undefined {
  const sel = editor.selection;
  if (!sel) {
    return undefined;
  }
  return {
    startLine: sel.start.line,
    startCharacter: sel.start.character,
    endLine: sel.end.line,
    endCharacter: sel.end.character,
  };
}

async function forwardEditorToPrimary(editor: vscode.TextEditor | undefined): Promise<void> {
  if (!editor || isForwardingFile) {
    return;
  }

  // Only forward real workspace/disk files; never touch internal webviews/output/settings
  if (editor.document.uri.scheme !== 'file') {
    return;
  }

  if (!ipcClient || !ipcClient.isConnected()) {
    return;
  }

  isForwardingFile = true;
  try {
    const uri = editor.document.uri.toString();
    const selection = extractSelection(editor);

    ipcClient.send({
      type: 'openFile',
      uri,
      selection,
    });

    // Close transient editor tab so Detached Agent Window stays pure Agent
    await vscode.commands.executeCommand('workbench.action.closeActiveEditor');
    await focusAgentPanel();
  } catch {
    // Keep detached window resilient
  } finally {
    isForwardingFile = false;
  }
}

async function handlePrimaryMessage(message: IpcMessage): Promise<void> {
  switch (message.type) {
    case 'primaryClosing':
      closedByPrimary = true;
      await vscode.commands.executeCommand('workbench.action.closeWindow');
      break;
    case 'dockBack':
      closedByPrimary = true;
      await vscode.commands.executeCommand('workbench.action.closeWindow');
      break;
    case 'focusDetached':
      await focusAgentPanel();
      break;
    default:
      break;
  }
}

async function triggerDockBack(): Promise<void> {
  if (ipcClient && activePrimaryWorkspacePath) {
    await ipcClient.sendAndFlush({
      type: 'detachedClosing',
      primaryWorkspacePath: activePrimaryWorkspacePath,
    });
  }
  closedByPrimary = true;
  await vscode.commands.executeCommand('workbench.action.closeWindow');
}

export async function activateDetachedMode(
  context: vscode.ExtensionContext,
  primaryWorkspacePath: string,
  outputChannel: vscode.OutputChannel,
): Promise<void> {
  activePrimaryWorkspacePath = primaryWorkspacePath;
  closedByPrimary = false;

  const info = resolveShadowWorkspace(context.globalStorageUri.fsPath, primaryWorkspacePath);

  const client = new IpcClient(info.socketPath, handlePrimaryMessage);
  ipcClient = client;

  context.subscriptions.push(
    vscode.commands.registerCommand('antigravityDetached.toggle', triggerDockBack),
    vscode.commands.registerCommand('antigravityDetached.dockBack', triggerDockBack),
    vscode.commands.registerCommand('antigravityDetached.popOut', async () => {
      await focusAgentPanel();
    }),
    vscode.commands.registerCommand('antigravityDetached.discoverCommands', async () => {
      await showDiscoveredAgentCommands(outputChannel);
    }),
    vscode.window.onDidChangeActiveTextEditor((editor) => {
      void forwardEditorToPrimary(editor);
    }),
  );

  // Apply pure Agent chrome immediately
  await applyPureAgentChrome();

  // Connect to Primary Window IPC server
  try {
    await client.connect({ retries: 20, retryDelayMs: 200 });
    await client.sendAndFlush({
      type: 'detachedReady',
      primaryWorkspacePath: info.primaryWorkspacePath,
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    outputChannel.appendLine(`[Detached] Could not connect to Primary Window IPC: ${detail}`);
  }

  // Re-verify pure Agent chrome once workbench finishes restoring any residual layout state
  const settleTimer = setTimeout(() => {
    void applyPureAgentChrome();
  }, 500);
  context.subscriptions.push({
    dispose: () => clearTimeout(settleTimer),
  });
}

export async function deactivateDetachedMode(): Promise<void> {
  const client = ipcClient;
  ipcClient = undefined;

  if (client) {
    if (!closedByPrimary && activePrimaryWorkspacePath) {
      await client.sendAndFlush({
        type: 'detachedClosing',
        primaryWorkspacePath: activePrimaryWorkspacePath,
      });
    }
    await client.dispose();
  }
}
