import * as vscode from 'vscode';
import { activateDetachedMode, deactivateDetachedMode } from './detachedMode.js';
import { activatePrimaryMode, deactivatePrimaryMode } from './primaryMode.js';
import { detectPrimaryWorkspaceFromDetached } from './shadowWorkspace.js';
import type { WindowRole } from './types.js';

let activeRole: WindowRole = 'primary';

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const outputChannel = vscode.window.createOutputChannel('Antigravity Detached Agent');
  context.subscriptions.push(outputChannel);

  const config = vscode.workspace.getConfiguration('antigravityDetached');
  const primaryWorkspacePath = detectPrimaryWorkspaceFromDetached(config);

  if (primaryWorkspacePath) {
    activeRole = 'detached';
    await vscode.commands.executeCommand('setContext', 'antigravityDetached.isDetached', true);
    await activateDetachedMode(context, primaryWorkspacePath, outputChannel);
  } else {
    activeRole = 'primary';
    await vscode.commands.executeCommand('setContext', 'antigravityDetached.isDetached', false);
    await activatePrimaryMode(context, outputChannel);
  }
}

export async function deactivate(): Promise<void> {
  if (activeRole === 'detached') {
    await deactivateDetachedMode();
  } else {
    await deactivatePrimaryMode();
  }
}
