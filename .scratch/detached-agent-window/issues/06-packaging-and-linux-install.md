# 06 - VSIX Packaging & Linux Installation (Fedora / CachyOS)

Status: resolved
Blocked by: 05

## Goal
Package the extension as a `.vsix` and provide a one-command dev/install workflow for Antigravity IDE on Fedora and CachyOS.

## Acceptance Criteria
- `npm run package` builds a clean `.vsix` via `@vscode/vsce`.
- `README.md` documents exact installation steps for Antigravity IDE on Fedora and CachyOS (both `.vsix` install and symlink dev mode).
- End-to-end manual smoke test checklist covers Pop Out, Dock Back, File Forwarding, Primary Close, and Multi-Project isolation.

## Comments
