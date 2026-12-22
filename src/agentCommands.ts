import * as vscode from 'vscode';
import {
  filterRelevantAgentCommands,
  selectAgentCommands,
  type ResolvedAgentCommands,
} from './agentCommandResolver.js';

export { filterRelevantAgentCommands, selectAgentCommands, type ResolvedAgentCommands };

export async function resolveAgentCommands(): Promise<ResolvedAgentCommands> {
  const config = vscode.workspace.getConfiguration('antigravityDetached');
  const toggleCommand = config.get<string>('agentToggleCommand', '').trim();
  const maximizeCommand = config.get<string>('agentMaximizeCommand', '').trim();
  const allCommands = await vscode.commands.getCommands(true);

  return selectAgentCommands(allCommands, {
    toggleCommand: toggleCommand || undefined,
    maximizeCommand: maximizeCommand || undefined,
  });
}

async function safeExecuteCommand(commandId: string): Promise<boolean> {
  try {
    await vscode.commands.executeCommand(commandId);
    return true;
  } catch {
    return false;
  }
}

export async function openAgentSidebar(): Promise<void> {
  const { openCommand } = await resolveAgentCommands();
  const ok = await safeExecuteCommand(openCommand);
  if (!ok && openCommand !== 'workbench.action.focusAuxiliaryBar') {
    await safeExecuteCommand('workbench.action.focusAuxiliaryBar');
  }
}

export async function closeAgentSidebar(): Promise<void> {
  const { closeCommand } = await resolveAgentCommands();
  const ok = await safeExecuteCommand(closeCommand);
  if (!ok && closeCommand !== 'workbench.action.closeAuxiliaryBar') {
    await safeExecuteCommand('workbench.action.closeAuxiliaryBar');
  }
}

export async function applyPureAgentChrome(): Promise<void> {
  // Collapse all non-agent workbench regions (window-local, does not alter global user settings)
  await safeExecuteCommand('workbench.action.closeSidebar');
  await safeExecuteCommand('workbench.action.closePanel');
  await safeExecuteCommand('workbench.action.closeAllEditors');

  const { openCommand, maximizeCommand } = await resolveAgentCommands();
  await safeExecuteCommand(openCommand);

  if (maximizeCommand) {
    await safeExecuteCommand(maximizeCommand);
  }
}

export async function focusAgentPanel(): Promise<void> {
  const { openCommand } = await resolveAgentCommands();
  await safeExecuteCommand(openCommand);
}

export async function showDiscoveredAgentCommands(
  outputChannel: vscode.OutputChannel,
): Promise<void> {
  const allCommands = await vscode.commands.getCommands(true);
  const matching = filterRelevantAgentCommands(allCommands);
  const resolved = await resolveAgentCommands();

  outputChannel.clear();
  outputChannel.appendLine('=== Antigravity Detached Agent: Command Discovery ===');
  outputChannel.appendLine(`Resolved openCommand     : ${resolved.openCommand}`);
  outputChannel.appendLine(`Resolved closeCommand    : ${resolved.closeCommand}`);
  outputChannel.appendLine(`Resolved maximizeCommand : ${resolved.maximizeCommand ?? '(none found)'}`);
  outputChannel.appendLine('');
  outputChannel.appendLine(`Matching registered commands (${matching.length}):`);
  for (const cmd of matching) {
    outputChannel.appendLine(`  - ${cmd}`);
  }
  outputChannel.show(true);
}
