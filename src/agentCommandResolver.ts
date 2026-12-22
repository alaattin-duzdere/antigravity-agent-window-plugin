export interface ResolvedAgentCommands {
  openCommand: string;
  closeCommand: string;
  maximizeCommand: string | undefined;
}

const OPEN_EXACT_CANDIDATES = [
  'antigravity.prioritized.chat.open',
  'antigravity.openChat',
  'antigravity.openAgent',
  'antigravity.agent.focus',
  'antigravity.chat.focus',
  'antigravity.toggleChat',
  'antigravity.toggleAgent',
  'workbench.action.focusAuxiliaryBar',
];

const CLOSE_EXACT_CANDIDATES = [
  'workbench.action.closeAuxiliaryBar',
  'antigravity.closeChat',
  'antigravity.closeAgent',
];

const MAXIMIZE_EXACT_CANDIDATES = [
  'antigravity.maximizePane',
  'antigravity.toggleMaximizePane',
  'antigravity.agent.maximize',
  'antigravity.chat.maximize',
  'workbench.action.toggleMaximizedAuxiliaryBar',
  'workbench.action.maximizeAuxiliaryBar',
];

const OPEN_PATTERNS = [
  /^antigravity\..*(chat|agent).*(open|focus)$/i,
  /^antigravity\..*(open|focus).*(chat|agent)$/i,
  /^(jetski|cascade|gemini).*\.(chat|agent).*(open|focus)$/i,
];

const MAXIMIZE_PATTERNS = [
  /^antigravity\..*maximize/i,
  /^(jetski|cascade|gemini).*maximize/i,
  /^workbench\.action\.(toggle)?maximiz.*auxiliarybar$/i,
];

/**
 * Pure heuristic command resolver (unit-testable without VS Code extension host).
 */
export function selectAgentCommands(
  registeredCommands: readonly string[],
  overrides: { toggleCommand?: string; maximizeCommand?: string } = {},
): ResolvedAgentCommands {
  const commandSet = new Set(registeredCommands);

  const pick = (
    override: string | undefined,
    exactCandidates: readonly string[],
    patterns: readonly RegExp[],
  ): string | undefined => {
    const trimmed = override?.trim();
    if (trimmed) {
      return trimmed;
    }
    for (const candidate of exactCandidates) {
      if (commandSet.has(candidate)) {
        return candidate;
      }
    }
    for (const pattern of patterns) {
      const match = registeredCommands.find((cmd) => pattern.test(cmd));
      if (match) {
        return match;
      }
    }
    return undefined;
  };

  const openCommand =
    pick(overrides.toggleCommand, OPEN_EXACT_CANDIDATES, OPEN_PATTERNS) ??
    'workbench.action.focusAuxiliaryBar';

  const closeCommand =
    pick(overrides.toggleCommand, CLOSE_EXACT_CANDIDATES, []) ??
    'workbench.action.closeAuxiliaryBar';

  const maximizeCommand = pick(
    overrides.maximizeCommand,
    MAXIMIZE_EXACT_CANDIDATES,
    MAXIMIZE_PATTERNS,
  );

  return { openCommand, closeCommand, maximizeCommand };
}

/**
 * Filters registered command IDs to those relevant to Antigravity Agent / Auxiliary Bar.
 */
export function filterRelevantAgentCommands(registeredCommands: readonly string[]): string[] {
  const relevant = /(antigravity|jetski|cascade|auxiliarybar|maximize.*bar|maximize.*pane)/i;
  return registeredCommands.filter((cmd) => relevant.test(cmd)).sort();
}
