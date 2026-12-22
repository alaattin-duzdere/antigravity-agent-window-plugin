# Spec: Antigravity Detached Agent Window

## 1. Problem & Goal

In **Antigravity IDE** (VS Code–based desktop IDE), the built-in Antigravity Agent panel is locked to the sidebar (`WebviewView`) and cannot be natively popped out into an independent OS window.

**Goal:** Build a clean, patch-free VS Code extension for Antigravity IDE on Linux (**Fedora** and **CachyOS**) that lets the user run the exact built-in Antigravity Agent panel in a **separate, independent OS window** (movable to a second monitor, switchable via `Alt+Tab`) with 1:1 pairing per project.

### Non-Goals
- No custom chat UI or re-implementation of the Antigravity Agent webview.
- No Electron / workbench JS/CSS monkey-patching (must survive Antigravity IDE updates cleanly).
- No Windows or macOS-specific window-management code in v1.
- No custom Wayland compositor rules or forced title prefixes (rely on VS Code's native per-workspace window geometry persistence).

---

## 2. Architecture Overview

Because VS Code's Extension API does not allow detaching another extension's or built-in sidebar `WebviewView` into a floating auxiliary window, this extension uses the **Shadow Workspace Minimal Second Window** architecture:

```
┌──────────────────────────────────────┐          Unix Domain Socket          ┌──────────────────────────────────────┐
│         Primary Window               │ ◄──────────────────────────────────► │       Detached Agent Window          │
│  (Normal Antigravity IDE workspace)  │     /tmp/agy-detached-<hash>.sock    │  (Shadow .code-workspace, pure Agent)│
│                                      │                                      │                                      │
│  • Full editor, sidebar, terminal    │   • openFile(uri, selection)         │  • Activity Bar / Status Bar hidden  │
│  • Sidebar auto-closes on Pop Out    │   • dockBack()                       │  • Editor area hidden                │
│  • Sidebar auto-reopens on Dock Back │   • primaryClosing()                 │  • Antigravity Agent maximized       │
│  • Owns the IPC server               │   • detachedReady() / heartbeat      │  • Intercepts file opens -> forwards │
└──────────────────────────────────────┘                                      └──────────────────────────────────────┘
```

### Key Components
1. **Shadow Workspace (`src/shadowWorkspace.ts`)**
   - For any open project folder `<projectPath>`, creates a deterministic, persistent `.code-workspace` file inside `context.globalStorageUri` (e.g., `workspaces/<sha256-16>.code-workspace`).
   - Because VS Code identifies workspaces by `.code-workspace` URI separately from the raw folder URI, Antigravity IDE opens a **second independent OS window** pointing to the exact same project folder without colliding with or focusing the Primary Window.
   - Because the `.code-workspace` file path is persistent per project, VS Code natively remembers the Detached Agent Window's size and position across sessions.
   - Contains window-scoped minimal UI settings plus a custom marker setting (`antigravityDetached.primaryWorkspacePath`) so the extension instance inside Window 2 immediately knows it is running in **Detached Mode**.

2. **Window Launcher (`src/windowLauncher.ts`)**
   - Resolves the running Antigravity IDE executable (from `process.execPath` / Electron binary resolution, `antigravity` in `PATH`, or user setting `antigravityDetached.ideExecutablePath`).
   - Launches `<ideBinary> --new-window <shadowWorkspacePath>`.

3. **Local IPC Bridge (`src/ipcBridge.ts`)**
   - Uses a per-project Unix Domain Socket (`$XDG_RUNTIME_DIR/agy-detached-<hash>.sock`, falling back to `/tmp/agy-detached-<hash>.sock`).
   - **Primary Window** hosts the IPC server; **Detached Agent Window** connects as the IPC client.
   - JSON-newline framed protocol:
     - `detachedReady` (Detached → Primary): Detached window activated and maximized Agent panel.
     - `detachedClosing` (Detached → Primary): Detached window is closing or docking back.
     - `openFile` (Detached → Primary): `{ uri, line?, character?, endLine?, endCharacter? }` — forward file open to Primary Window.
     - `primaryClosing` (Primary → Detached): Primary window is closing; Detached window should close cleanly.
     - `focusDetached` (Primary → Detached): Bring Detached window to front (optional/best-effort).
     - `dockBack` (Primary → Detached): Close Detached window and restore sidebar in Primary.

4. **Primary Mode (`src/primaryMode.ts`)**
   - Registers `Pop Out Agent Window` / `Dock Agent Window` toggle command (`Ctrl+Alt+E`).
   - On **Pop Out**:
     - Ensures shadow workspace file exists.
     - Starts IPC server (if not already listening).
     - Launches Detached Agent Window (or focuses if already connected).
     - Once `detachedReady` arrives (or after a short fallback timeout), closes the Antigravity Agent sidebar in the Primary Window.
   - On **Detached Window Close / Dock Back**:
     - Automatically re-opens the Antigravity Agent sidebar in the Primary Window.
   - On **Primary Window Close** (`deactivate()`):
     - Sends `primaryClosing` over IPC so the paired Detached Agent Window closes automatically.
   - On `openFile` message from Detached:
     - Opens the file in Primary Window's active editor group, reveals the requested range/selection, and focuses the editor.

5. **Detached Mode (`src/detachedMode.ts`)**
   - Detected on `activate()` via `antigravityDetached.primaryWorkspacePath` in workspace configuration.
   - Applies Pure Agent chrome:
     - Window-scoped `.code-workspace` settings hide Activity Bar, Status Bar, Primary Sidebar, and Editor Tabs.
     - Executes Antigravity IDE's built-in commands to open and maximize the Agent panel.
   - Connects to the Primary Window's IPC server and sends `detachedReady`.
   - **File Forwarding Interceptor**:
     - Listens to `vscode.window.onDidChangeActiveTextEditor` (and custom/diff editors where applicable).
     - When a project file opens in the Detached Window (e.g., clicking a file link inside Agent chat), extracts URI + cursor/selection, sends `openFile` to Primary Window via IPC, closes the editor tab in Detached Window, and re-maximizes the Agent panel.
   - On `primaryClosing` or `dockBack`:
     - Closes the Detached Window cleanly (`workbench.action.closeWindow`).
   - On `deactivate()`:
     - Sends `detachedClosing` to Primary Window so Primary immediately re-opens its Agent sidebar.

---

## 3. User Interface & Controls (English)

| Item | Value |
| :--- | :--- |
| **Toggle Command** | `antigravityDetached.toggle` — `Antigravity: Toggle Detached Agent Window` |
| **Pop Out Command** | `antigravityDetached.popOut` — `Antigravity: Pop Out Agent Window` |
| **Dock Back Command** | `antigravityDetached.dockBack` — `Antigravity: Dock Agent Window` |
| **Default Keybinding** | `Ctrl+Alt+E` (works in both Primary and Detached windows) |
| **Title Bar Button** | `window/title` (and `editor/title` in Primary) icon button using VS Code codicons (`$(empty-window)` for Pop Out, `$(dock-right)` / `$(close-all)` for Dock Back) |
| **Context Keys** | `antigravityDetached.isDetached`, `antigravityDetached.isPoppedOut` |

---

## 4. Configuration Settings

To guarantee resilience across Antigravity IDE updates without hardcoding fragile internals:

- `antigravityDetached.ideExecutablePath` (`string`, default `""`): Optional override for the Antigravity IDE binary path. Auto-detected when empty.
- `antigravityDetached.agentToggleCommand` (`string`, default `""`): Command ID to toggle/open/close the Antigravity Agent sidebar (auto-probed from registered commands on first run if empty).
- `antigravityDetached.agentMaximizeCommand` (`string`, default `""`): Command ID to maximize the Antigravity Agent pane (auto-probed on first run if empty).

---

## 5. Multi-Workspace & Edge Cases

- **Multiple Projects:** Every Primary Window hashes its canonical workspace folder path to derive both its shadow `.code-workspace` filename and its Unix socket path → strict 1:1 isolation.
- **Stale Socket Cleanup:** Before binding the IPC server, Primary checks if a socket file already exists and probes whether a live server responds; if stale (`ECONNREFUSED`), unlinks and rebinds.
- **Orphaned Detached Window:** If the Primary Window crashes (`SIGKILL`), the IPC socket disconnects (`end`/`close` event). Detached Mode can detect the dropped socket and either close cleanly or keep running until closed (configurable; default: close cleanly only on explicit `primaryClosing`, ignore transient drops, and re-try reconnect briefly).
- **Non-file URIs / Untitled / Internal Panels:** File Forwarding only intercepts real workspace/file URIs (`file` scheme) and ignores internal webviews or output channels so the Agent panel itself is never disrupted.

---

## 6. Verification Checklist (Pre-Implementation Discovery)

Before finalizing command IDs in Issue 04:
1. Inspect registered `vscode.commands.getCommands(true)` inside Antigravity IDE to record the exact command IDs for:
   - Opening/closing the Antigravity Agent sidebar
   - Maximizing the Antigravity Agent pane
   - (Optional) Contributing a button directly to the Agent sidebar's `view/title` menu if its view ID is public.
2. Verify that Antigravity IDE shares conversation history between `<projectPath>` and a `.code-workspace` pointing to `<projectPath>`.
