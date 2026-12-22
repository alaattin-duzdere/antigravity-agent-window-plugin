# Antigravity Detached Agent Window

A patch-free VS Code extension for **Antigravity IDE** on Linux (**Fedora** and **CachyOS**) that lets you run the built-in Antigravity Agent panel in an **independent OS window** with 1:1 per-project pairing.

## Features

- **Pure Agent Window:** Opens a second Antigravity IDE window backed by a persistent Shadow `.code-workspace` file (stored under `globalStorageUri`, never touching your project repo) with Activity Bar, Status Bar, Primary Sidebar, and Editor chrome hidden so the built-in Agent panel fills the window.
- **Automatic Sidebar Sync:** Popping out closes the Agent sidebar in the Primary Window; docking back or closing the Detached Agent Window restores it automatically.
- **Paired Lifecycle:** Closing the Primary Window automatically closes its paired Detached Agent Window.
- **File Forwarding:** Clicking a file link inside the Detached Agent Window opens the file (preserving line/column selection) in the Primary Window and closes the transient tab in the Detached Window.
- **Multi-Project 1:1 Isolation:** Each open project has its own Shadow Workspace and Unix Domain Socket (`$XDG_RUNTIME_DIR/agy-detached-<hash>.sock`).

## Controls

- **Shortcut:** `Ctrl+Alt+E` — Toggle Detached Agent Window (Pop Out / Dock Back)
- **Status Bar Button:** Bottom-right `Pop Out Agent` / `Dock Agent` button (next to Antigravity status items).
- **Editor Title Button:** Pop Out (`$(empty-window)`) and Dock Back (`$(layout-sidebar-right)`) icons in the editor toolbar.
- **Command Palette:**
  - `Antigravity: Toggle Detached Agent Window`
  - `Antigravity: Pop Out Agent Window`
  - `Antigravity: Dock Agent Window`
  - `Antigravity: Discover Agent Command IDs`

## Installation on Fedora & CachyOS

### Option 1: Install from `.vsix` (Recommended)

```bash
npm install
npm run package
```

Then install the generated `.vsix` in Antigravity IDE:

```bash
antigravity --install-extension ./antigravity-agent-window-plugin-0.1.1.vsix
```

Or via UI: **Extensions (`Ctrl+Shift+X`) → `...` menu → Install from VSIX...** → select `antigravity-agent-window-plugin-0.1.1.vsix`.

### Option 2: Local Dev Symlink (Fast Iteration)

```bash
npm install
npm run build
ln -s "$(pwd)" ~/.antigravity/extensions/local.antigravity-agent-window-plugin-0.1.1
```

Reload Antigravity IDE (`Developer: Reload Window`). Run `npm run watch` during development.

## Configuration & Troubleshooting

If an Antigravity IDE update changes internal command IDs or the binary path isn't auto-detected:

1. Run **`Antigravity: Discover Agent Command IDs`** from the Command Palette (`Ctrl+Shift+P`).
2. Review the output channel (`Antigravity Detached Agent`) and optionally set:
   - `antigravityDetached.ideExecutablePath`: Full path to your `antigravity` executable.
   - `antigravityDetached.agentToggleCommand`: Exact command ID to open/focus the Agent sidebar.
   - `antigravityDetached.agentMaximizeCommand`: Exact command ID to maximize the Agent pane.

## Smoke Test Checklist

- [ ] Open a project folder in Antigravity IDE and press `Ctrl+Alt+E` → Detached Agent Window opens on the same project and Primary Window's Agent sidebar closes.
- [ ] Move the Detached Agent Window to a second monitor and resize it.
- [ ] Click a file link inside the Agent chat → file opens in the Primary Window at the target line, Detached Window remains pure Agent.
- [ ] Press `Ctrl+Alt+E` (or close the Detached Window) → Primary Window's Agent sidebar re-opens automatically.
- [ ] Pop out again, then close the Primary Window → Detached Agent Window closes automatically.
- [ ] Open two different projects in two Primary Windows → each can pop out its own independent Detached Agent Window without cross-talk.

## Development

```bash
npm install
npm run typecheck
npm run build
npm test
npm run package
```
