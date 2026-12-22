# 04 - Detached Window Chrome & Agent Maximize

Status: resolved
Blocked by: 02

## Goal
Configure the Detached Agent Window to present a pure Agent-only experience (no Activity Bar, Status Bar, Primary Sidebar, or Editor chrome) with the Antigravity Agent panel maximized automatically on startup.

## Acceptance Criteria
- Discovers or resolves Antigravity IDE's built-in Agent toggle and maximize command IDs (with user-setting override support and diagnostic command to list matching `antigravity.*` / `workbench.*` commands).
- On Detached Window activation:
  - Sets `antigravityDetached.isDetached` context key to `true`.
  - Ensures Agent panel is opened and maximized.
  - Exposes Dock Back button in `window/title` and `Ctrl+Alt+E` shortcut.
- Verified not to alter any global user settings (Primary Window chrome stays untouched).

## Comments
