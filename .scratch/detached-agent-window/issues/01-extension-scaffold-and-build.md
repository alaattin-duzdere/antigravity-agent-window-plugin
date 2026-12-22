# 01 - Extension Scaffold & Build Pipeline

Status: resolved

## Goal
Set up the VS Code extension TypeScript project with `esbuild` bundling, strict TypeScript configuration, Vitest unit test runner, and `package.json` contributions (commands, keybindings, menus, settings).

## Acceptance Criteria
- `npm run build` compiles `src/extension.ts` into `dist/extension.js` cleanly with zero errors.
- `npm run typecheck` passes with `strict: true`.
- `npm test` runs Vitest unit tests.
- `package.json` declares:
  - `antigravityDetached.toggle`, `antigravityDetached.popOut`, `antigravityDetached.dockBack`
  - Default keybinding `ctrl+alt+e`
  - `window/title` menu buttons conditioned on `antigravityDetached.isDetached` / `antigravityDetached.isPoppedOut`
  - Configuration settings (`ideExecutablePath`, `agentToggleCommand`, `agentMaximizeCommand`).

## Comments
