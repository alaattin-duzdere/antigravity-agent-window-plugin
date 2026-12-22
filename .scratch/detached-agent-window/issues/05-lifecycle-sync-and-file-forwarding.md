# 05 - Lifecycle Synchronization & File Forwarding

Status: resolved
Blocked by: 02, 03, 04

## Goal
Wire Primary Mode (`src/primaryMode.ts`), Detached Mode (`src/detachedMode.ts`), and Window Launcher (`src/windowLauncher.ts`) so both windows stay seamlessly synchronized.

## Acceptance Criteria
- **Pop Out (`Ctrl+Alt+E` or button in Primary):** launches Detached Window, waits for `detachedReady`, closes Agent sidebar in Primary Window.
- **Dock Back (`Ctrl+Alt+E` or closing Detached Window):** sends `detachedClosing`, closes Detached Window, automatically re-opens Agent sidebar in Primary Window.
- **Primary Close:** `deactivate()` sends `primaryClosing`, causing the paired Detached Window to close automatically.
- **File Forwarding:** clicking a file link in Detached Window opens the file (+ line/column selection) in Primary Window, closes the tab in Detached Window, and keeps the Agent panel maximized.
- **Multi-Project:** two open Primary Windows each manage their own independent Detached Window without cross-talk.

## Comments
