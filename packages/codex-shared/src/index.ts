export type CodexAuthMode = 'chatgpt' | 'apikey' | 'chatgptAuthTokens' | null;
export type CodexSandboxMode = 'read-only' | 'workspace-write' | 'danger-full-access';
export type CodexApprovalPolicy = 'never' | 'on-request' | 'on-failure' | 'untrusted';

export interface CodexRateLimitState {
  usedPercent: number;
  limitLabel: string;
  resetsAt: string | null;
}

export interface CodexWorkspaceSummary {
  root: string;
  fileCount: number;
  directoryCount: number;
  writable: boolean;
}

export interface CodexWorkspaceSelectionRequest {
  root: string;
  recursive?: boolean;
  includeGitStatus?: boolean;
}

export interface CodexWorkspaceSelectionResponse {
  ok: true;
  workspace: CodexWorkspaceSummary;
}

export interface CodexSessionSummary {
  id: string;
  title: string;
  authMode: CodexAuthMode;
  model: string;
  lastUpdatedAt: string;
}

export type CodexThreadMessageRole = 'user' | 'assistant' | 'system' | 'tool';

export interface CodexThreadMessage {
  id: string;
  role: CodexThreadMessageRole;
  content: string;
  createdAt: string;
}

export interface CodexThreadSummary {
  id: string;
  title: string;
  messages: CodexThreadMessage[];
  updatedAt: string;
}

export interface CodexDiffHunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  content: string;
}

export interface CodexFileDiffSummary {
  path: string;
  changeType: 'added' | 'modified' | 'deleted' | 'renamed';
  hunks: CodexDiffHunk[];
}

export interface CodexDiffSummary {
  id: string;
  title: string;
  files: CodexFileDiffSummary[];
  updatedAt: string;
}

export interface CodexWorkbenchConfig {
  agentBaseUrl: string;
  defaultAuthMode: Exclude<CodexAuthMode, null>;
  allowApiKeyFallback: boolean;
  defaultLanguage: 'en' | 'es';
  compact?: boolean;
}

export interface CodexWorkbenchData {
  productName: string;
  productSubtitle: string;
  authMode: CodexAuthMode;
  rateLimits: CodexRateLimitState;
  workspace: CodexWorkspaceSummary | null;
  sessions: CodexSessionSummary[];
  activeThread: CodexThreadSummary | null;
  pendingDiffs: CodexDiffSummary[];
  statusLabel: string;
}

export const CODEX_HEALTH_PATH = '/health';
export const CODEX_WORKBENCH_STATUS_PATH = '/api/workbench/status';
export const CODEX_WORKBENCH_EVENTS_PATH = '/api/workbench/events';
export const CODEX_WORKBENCH_SESSIONS_PATH = '/api/workbench/sessions';
export const CODEX_WORKBENCH_CHAT_PATH = '/api/workbench/chat';
export const CODEX_WORKBENCH_FILES_PATH = '/api/workbench/files';
export const CODEX_WORKBENCH_FILES_ACTION_PATH = '/api/workbench/files/action';
export const CODEX_WORKBENCH_FILE_PATH = '/api/workbench/file';
export const CODEX_WORKBENCH_FILE_RAW_PATH = '/api/workbench/file/raw';
export const CODEX_WORKBENCH_CONSOLE_EXEC_PATH = '/api/workbench/console/exec';
export const CODEX_WORKBENCH_CONSOLE_HISTORY_PATH = '/api/workbench/console/history';
export const CODEX_WORKBENCH_LOGS_PATH = '/api/workbench/logs';
export const CODEX_WORKBENCH_CONFIG_PATH = '/api/workbench/config';
export const CODEX_APP_SERVER_STATUS_PATH = '/api/workbench/agent/status';
export const CODEX_APP_SERVER_START_PATH = '/api/workbench/agent/start';
export const CODEX_APP_SERVER_STOP_PATH = '/api/workbench/agent/stop';
export const CODEX_WORKBENCH_AUTH_STATUS_PATH = '/api/workbench/auth/status';
export const CODEX_WORKBENCH_AUTH_CHATGPT_START_PATH = '/api/workbench/auth/chatgpt/start';
export const CODEX_WORKBENCH_AUTH_APIKEY_PATH = '/api/workbench/auth/apikey';
export const CODEX_WORKBENCH_RUNTIME_POLICY_PATH = '/api/workbench/runtime/policy';

export interface CodexWorkbenchStatusResponse {
  ok: true;
  data: CodexWorkbenchData;
}

export interface CodexUpsertSessionRequest {
  session: CodexSessionSummary;
}

export interface CodexUpsertSessionResponse {
  ok: true;
  session: CodexSessionSummary;
}

export interface CodexChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt: string;
}

export interface CodexChatRequest {
  prompt: string;
  threadId?: string;
  model?: string;
  effort?: 'low' | 'medium' | 'high';
  summary?: 'auto' | 'verbose' | 'none';
  includeApplyPatchTool?: boolean;
  cwd?: string;
  contextPaths?: string[];
}

export interface CodexChatResponse {
  ok: true;
  threadId: string;
  message: CodexChatMessage;
  provider: 'runtime' | 'local';
}

export interface CodexFileEntry {
  name: string;
  relativePath: string;
  type: 'file' | 'directory';
  extension: string | null;
  hidden: boolean;
  hasChildren: boolean;
}

export interface CodexFileExplorerResponse {
  ok: true;
  root: string;
  requestedPath: string;
  entries: CodexFileEntry[];
}

export type CodexFileActionType =
  | 'rename-file'
  | 'rename-directory'
  | 'delete-file'
  | 'delete-directory'
  | 'create-file'
  | 'move-entry';

export interface CodexFileActionRequest {
  action: CodexFileActionType;
  targetPath: string;
  destinationPath?: string;
  name?: string;
  content?: string;
}

export interface CodexFileActionResponse {
  ok: true;
  action: CodexFileActionType;
  targetPath: string;
  resultingPath?: string;
}

export interface CodexWorkbenchRouteConfig {
  path: string;
  model: string;
  effort: 'low' | 'medium' | 'high';
  summary: 'auto' | 'verbose' | 'none';
  includeApplyPatchTool: boolean;
  agentsMd: string;
  updatedAt: string;
}

export interface CodexWorkbenchConfigResponse {
  ok: true;
  config: CodexWorkbenchRouteConfig;
}

export interface CodexWorkbenchConfigUpsertRequest {
  path: string;
  model?: string;
  effort?: 'low' | 'medium' | 'high';
  summary?: 'auto' | 'verbose' | 'none';
  includeApplyPatchTool?: boolean;
  agentsMd?: string;
}

export type CodexFileViewKind = 'text' | 'image' | 'audio' | 'video' | 'binary';

export interface CodexFileContentResponse {
  ok: true;
  root: string;
  relativePath: string;
  kind: CodexFileViewKind;
  mime: string;
  size: number;
  updatedAt: string;
  content?: string;
  truncated?: boolean;
  rawUrl?: string;
}

export interface CodexConsoleExecRequest {
  command: string;
  cwd?: string;
  shell?: 'windows' | 'linux' | 'ubuntu' | 'debian' | 'auto';
}

export interface CodexConsoleEntry {
  id: string;
  command: string;
  cwd: string;
  startedAt: string;
  finishedAt: string;
  exitCode: number | null;
  timedOut: boolean;
  stdout: string;
  stderr: string;
}

export interface CodexConsoleExecResponse {
  ok: true;
  entry: CodexConsoleEntry;
}

export interface CodexConsoleHistoryResponse {
  ok: true;
  entries: CodexConsoleEntry[];
}

export type CodexWorkbenchLogLevel = 'info' | 'warn' | 'error';

export interface CodexWorkbenchLogEntry {
  id: string;
  timestamp: string;
  day: string;
  scope: 'chat' | 'console' | 'files' | 'logs' | 'runtime' | 'ui';
  level: CodexWorkbenchLogLevel;
  message: string;
  meta?: Record<string, unknown>;
}

export interface CodexWorkbenchLogsResponse {
  ok: true;
  date: string;
  availableDates: string[];
  entries: CodexWorkbenchLogEntry[];
}

export interface CodexWorkbenchLogsClearResponse {
  ok: true;
  cleared: string[];
}

export type CodexAppServerRuntimeStatus = 'stopped' | 'starting' | 'running' | 'error';

export interface CodexAppServerRuntimeSummary {
  status: CodexAppServerRuntimeStatus;
  pid: number | null;
  authMode: Exclude<CodexAuthMode, null> | null;
  sandboxMode: CodexSandboxMode;
  approvalPolicy: CodexApprovalPolicy;
  lastError: string | null;
  command: string | null;
  healthUrl: string | null;
  startedAt: string | null;
  lastStartAttemptAt: string | null;
  startAttempts: number;
}

export interface CodexAppServerStatusResponse {
  ok: true;
  appServer: CodexAppServerRuntimeSummary;
}

export interface CodexRuntimePolicyResponse {
  ok: true;
  policy: {
    sandboxMode: CodexSandboxMode;
    approvalPolicy: CodexApprovalPolicy;
    enforcedBy: 'env';
  };
}

export interface CodexAuthStatusResponse {
  ok: true;
  authMode: CodexAuthMode;
  connected: boolean;
  loginUrl: string | null;
  provider: 'runtime' | 'local';
  message: string | null;
}

export interface CodexStartChatgptLoginResponse {
  ok: true;
  started: boolean;
  authMode: 'chatgpt';
  loginUrl: string | null;
  provider: 'runtime' | 'local';
  message: string | null;
}

export interface CodexSetApiKeyRequest {
  apiKey: string;
}

export interface CodexSetApiKeyResponse {
  ok: true;
  configured: boolean;
  authMode: 'apikey';
  provider: 'runtime' | 'local';
  message: string | null;
}

export type CodexAgentEvent =
  | { type: 'agent.status'; status: 'starting' | 'ready' | 'error' }
  | { type: 'auth.mode.changed'; mode: CodexAuthMode }
  | { type: 'auth.rate_limits.updated'; value: CodexRateLimitState }
  | { type: 'workspace.selected'; workspace: CodexWorkspaceSummary }
  | { type: 'thread.created'; thread: CodexThreadSummary }
  | { type: 'thread.message.added'; threadId: string; message: CodexThreadMessage }
  | { type: 'diff.updated'; diff: CodexDiffSummary }
  | { type: 'session.updated'; session: CodexSessionSummary }
  | { type: 'error'; code: string; message: string };

export const mockThread: CodexThreadSummary = {
  id: 'thread_01',
  title: 'Refactor navbar spacing',
  messages: [
    {
      id: 'msg_01',
      role: 'user',
      content: 'Please reduce vertical spacing in the navbar to 12px.',
      createdAt: '2026-03-19T12:00:00Z'
    },
    {
      id: 'msg_02',
      role: 'assistant',
      content: 'Done. I updated the spacing scale and aligned mobile breakpoints.',
      createdAt: '2026-03-19T12:01:00Z'
    }
  ],
  updatedAt: '2026-03-19T12:01:00Z'
};

export const mockDiffs: CodexDiffSummary[] = [
  {
    id: 'diff_01',
    title: 'Navbar spacing refinement',
    files: [
      {
        path: 'src/components/Navbar.tsx',
        changeType: 'modified',
        hunks: [
          {
            oldStart: 12,
            oldLines: 2,
            newStart: 12,
            newLines: 2,
            content: '- padding: 16px 20px;\n+ padding: 12px 20px;'
          }
        ]
      }
    ],
    updatedAt: '2026-03-19T12:02:00Z'
  }
];

export const mockWorkbenchData: CodexWorkbenchData = {
  productName: 'Codex Workbench',
  productSubtitle: 'Reusable npm packages for Astro and Node.js.',
  authMode: 'chatgpt',
  rateLimits: {
    usedPercent: 42,
    limitLabel: 'ChatGPT credits',
    resetsAt: null
  },
  workspace: {
    root: '/Users/example/projects/client-portal',
    fileCount: 128,
    directoryCount: 19,
    writable: true
  },
  sessions: [
    {
      id: 'sess_01',
      title: 'Refactor navbar spacing',
      authMode: 'chatgpt',
      model: 'gpt-5.4',
      lastUpdatedAt: '2026-03-19T12:00:00Z'
    },
    {
      id: 'sess_02',
      title: 'Add API key fallback flow',
      authMode: 'apikey',
      model: 'gpt-5.4-mini',
      lastUpdatedAt: '2026-03-19T12:30:00Z'
    }
  ],
  activeThread: mockThread,
  pendingDiffs: mockDiffs,
  statusLabel: 'Agent connected'
};
