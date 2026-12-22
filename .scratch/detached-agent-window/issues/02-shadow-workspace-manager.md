# 02 - Shadow Workspace Manager

Status: resolved
Blocked by: 01

## Goal
Implement deterministic, per-project `.code-workspace` generation in `context.globalStorageUri` so Antigravity IDE can open a second independent OS window bound to the exact same project folder without polluting the user's repository.

## Acceptance Criteria
- Given a canonical workspace folder path, computes a stable SHA-256 hash prefix (`16` hex chars) for the shadow `.code-workspace` filename.
- Writes a valid `.code-workspace` JSON with:
  - `folders: [{ path: primaryWorkspacePath }]`
  - Window-scoped minimal UI settings (Activity Bar hidden, Status Bar hidden, Editor Tabs hidden, etc.)
  - Role marker setting `antigravityDetached.primaryWorkspacePath`
- Reuses the existing shadow `.code-workspace` file across sessions so VS Code natively preserves window size/position.
- Unit tests cover hash stability, JSON structure, and role detection.

## Comments
