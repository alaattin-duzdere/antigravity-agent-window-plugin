# 03 - Unix Domain Socket IPC Bridge

Status: resolved
Blocked by: 01

## Goal
Implement a lightweight, per-project Unix Domain Socket IPC layer (`src/ipcBridge.ts`) for bidirectional JSON-newline messaging between the Primary Window (server) and Detached Agent Window (client).

## Acceptance Criteria
- Uses `$XDG_RUNTIME_DIR/agy-detached-<hash>.sock` (fallback `/tmp/agy-detached-<hash>.sock`) with `0600` permissions.
- Handles stale socket cleanup on server startup (`ECONNREFUSED` probe).
- Supports typed messages: `detachedReady`, `detachedClosing`, `openFile`, `primaryClosing`, `dockBack`, `focusDetached`.
- Handles partial chunks / multiple JSON frames per TCP/Unix data event safely.
- Unit tests verify server-client roundtrips, multi-frame parsing, stale socket recovery, and clean teardown.

## Comments
