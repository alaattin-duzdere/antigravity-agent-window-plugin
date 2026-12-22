export type WindowRole = 'primary' | 'detached';

export interface FileSelection {
  startLine: number;
  startCharacter: number;
  endLine: number;
  endCharacter: number;
}

export type IpcMessage =
  | { type: 'detachedReady'; primaryWorkspacePath: string }
  | { type: 'detachedClosing'; primaryWorkspacePath: string }
  | { type: 'openFile'; uri: string; selection?: FileSelection }
  | { type: 'primaryClosing' }
  | { type: 'dockBack' }
  | { type: 'focusDetached' };

export interface ShadowWorkspaceInfo {
  primaryWorkspacePath: string;
  projectHash: string;
  workspaceFilePath: string;
  socketPath: string;
}
