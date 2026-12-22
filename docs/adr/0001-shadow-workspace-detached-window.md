# ADR 0001: Shadow Workspace Minimal Second Window for Detached Agent

- **Status:** Accepted
- **Date:** 2026-12-22

## Context

In Antigravity IDE (a VS Code–based desktop IDE), the Antigravity Agent panel is implemented as a built-in sidebar `WebviewView`. The user wants to run the exact built-in Agent UI and live conversation history in a separate, independent OS window (e.g., on a second monitor) on Linux (Fedora and CachyOS), with a clean extension that does not break on IDE updates.

Standard VS Code Extension APIs do not permit a third-party extension to reparent or detach another extension's or built-in sidebar `WebviewView` into a floating auxiliary window (`workbench.action.moveEditorToNewWindow` only applies to editor tabs).

## Decision

Use a **Shadow Workspace Minimal Second Window** architecture backed by a **Unix Domain Socket IPC Bridge**:

1. Generate a persistent, per-project `.code-workspace` file inside `context.globalStorageUri` pointing to the same project folder as the Primary Window.
2. Open that Shadow Workspace in a second Antigravity IDE window with window-scoped minimal chrome settings and the built-in Agent panel maximized.
3. Synchronize lifecycle (sidebar auto-close/re-open, teardown on primary close) and File Forwarding between the two windows via a per-project Unix Domain Socket.

## Alternatives Considered

1. **Workbench / Electron JS Monkey-Patching**: Injecting code into Antigravity IDE's workbench bundle to reparent the Agent DOM into an auxiliary window. Rejected because IDE updates overwrite patches, trigger corruption warnings, and create high maintenance burden.
2. **Custom WebviewPanel Chat UI**: Building a custom chat UI inside a detachable `WebviewPanel` talking to a CLI/SDK. Rejected because the user requires the exact built-in Antigravity Agent UI and native conversation state.
3. **Antigravity App Bridge**: Opening the standalone Antigravity App instead. Rejected because the user specifically wants an Antigravity IDE extension keeping the IDE side panel workflow.

## Consequences

- **Positive:** Zero IDE file patching; survives Antigravity IDE updates; exact built-in Agent UI and workspace context; VS Code natively remembers detached window geometry per Shadow Workspace.
- **Negative / Trade-offs:** Runs a second Antigravity IDE window process (higher RAM than a single-process auxiliary window); depends on Antigravity IDE exposing toggle/maximize command IDs (mitigated by auto-discovery + configurable command ID settings).
