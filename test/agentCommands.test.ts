import { describe, expect, it } from 'vitest';
import {
  filterRelevantAgentCommands,
  selectAgentCommands,
} from '../src/agentCommandResolver.js';

describe('agentCommands', () => {
  it('prefers Antigravity-specific open and maximize commands when registered', () => {
    const commands = [
      'workbench.action.focusAuxiliaryBar',
      'workbench.action.closeAuxiliaryBar',
      'workbench.action.toggleMaximizedAuxiliaryBar',
      'antigravity.openChat',
      'antigravity.maximizePane',
    ];

    const resolved = selectAgentCommands(commands);
    expect(resolved.openCommand).toBe('antigravity.openChat');
    expect(resolved.closeCommand).toBe('workbench.action.closeAuxiliaryBar');
    expect(resolved.maximizeCommand).toBe('antigravity.maximizePane');
  });

  it('falls back to Auxiliary Bar commands when Antigravity commands are unknown', () => {
    const commands = [
      'workbench.action.focusAuxiliaryBar',
      'workbench.action.closeAuxiliaryBar',
      'workbench.action.toggleMaximizedAuxiliaryBar',
    ];

    const resolved = selectAgentCommands(commands);
    expect(resolved.openCommand).toBe('workbench.action.focusAuxiliaryBar');
    expect(resolved.closeCommand).toBe('workbench.action.closeAuxiliaryBar');
    expect(resolved.maximizeCommand).toBe('workbench.action.toggleMaximizedAuxiliaryBar');
  });

  it('matches regex patterns for newer/renamed Antigravity commands', () => {
    const commands = [
      'antigravity.panel.agent.open',
      'antigravity.panel.maximizeView',
      'workbench.action.closeAuxiliaryBar',
    ];

    const resolved = selectAgentCommands(commands);
    expect(resolved.openCommand).toBe('antigravity.panel.agent.open');
    expect(resolved.maximizeCommand).toBe('antigravity.panel.maximizeView');
  });

  it('respects explicit user overrides', () => {
    const resolved = selectAgentCommands(['workbench.action.focusAuxiliaryBar'], {
      toggleCommand: 'custom.antigravity.toggle',
      maximizeCommand: 'custom.antigravity.maximize',
    });

    expect(resolved.openCommand).toBe('custom.antigravity.toggle');
    expect(resolved.closeCommand).toBe('custom.antigravity.toggle');
    expect(resolved.maximizeCommand).toBe('custom.antigravity.maximize');
  });

  it('filters relevant diagnostic commands cleanly', () => {
    const filtered = filterRelevantAgentCommands([
      'editor.action.formatDocument',
      'antigravity.openChat',
      'workbench.action.toggleAuxiliaryBar',
      'git.commit',
    ]);

    expect(filtered).toEqual([
      'antigravity.openChat',
      'workbench.action.toggleAuxiliaryBar',
    ]);
  });
});
