# Glossary

Shared domain vocabulary for the Antigravity Detached Agent Window extension.

- **Primary Window**: The user's normal Antigravity IDE window where code editing, terminal work, and debugging happen. Hosts the IPC server and owns the paired Detached Agent Window's lifecycle.
- **Detached Agent Window**: A second, independent OS window of Antigravity IDE opened via a Shadow Workspace, stripped of editor chrome so the built-in Antigravity Agent panel fills the entire window.
- **Shadow Workspace**: A deterministic, persistent `.code-workspace` file stored under the extension's `globalStorageUri` that points to the Primary Window's project folder. Allows Antigravity IDE to open a second window on the same project and remember its window geometry without modifying the project repository.
- **IPC Bridge**: The per-project Unix Domain Socket channel (`agy-detached-<hash>.sock`) connecting a Primary Window (server) and its paired Detached Agent Window (client).
- **Pop Out**: The action of launching (or focusing) the Detached Agent Window for the current project and automatically closing the Agent sidebar in the Primary Window.
- **Dock Back**: The action of closing the Detached Agent Window and automatically restoring the Agent sidebar in the Primary Window.
- **File Forwarding**: Intercepting file opens triggered inside the Detached Agent Window (e.g., clicking a file link in Agent chat), forwarding the file URI and cursor/selection range to the Primary Window over the IPC Bridge, and closing the transient tab in the Detached Agent Window.
