import type {
  CodexAuthMode,
  CodexDiffSummary,
  CodexRateLimitState,
  CodexSessionSummary,
  CodexThreadMessage,
  CodexThreadSummary,
  CodexUpsertSessionResponse,
  CodexWorkbenchData,
  CodexWorkspaceSummary
} from '@luxicode/codex-shared';
import type { CodexBackendEnv } from '../config/env';

export interface CodexWorkbenchSnapshotPatch {
  statusLabel?: string;
  authMode?: CodexWorkbenchData['authMode'];
  rateLimits?: CodexRateLimitState;
  workspace?: CodexWorkspaceSummary | null;
  sessions?: CodexSessionSummary[];
  activeThread?: CodexThreadSummary | null;
  pendingDiffs?: CodexDiffSummary[];
}

export interface CodexAppServerBridge {
  fetchWorkbenchPatch(): Promise<CodexWorkbenchSnapshotPatch | null>;
  upsertSession(session: CodexSessionSummary): Promise<CodexUpsertSessionResponse | null>;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function pickField<T>(obj: Record<string, unknown>, ...keys: string[]): T | undefined {
  for (const key of keys) {
    if (key in obj) return obj[key] as T;
  }
  return undefined;
}

function normalizeAuthMode(input: unknown): CodexAuthMode | undefined {
  if (input === null) return null;
  if (typeof input !== 'string') return undefined;
  if (input === 'chatgpt') return 'chatgpt';
  if (input === 'apikey' || input === 'api_key') return 'apikey';
  if (input === 'chatgptAuthTokens' || input === 'chatgpt_auth_tokens') return 'chatgptAuthTokens';
  return undefined;
}

function normalizeSessions(input: unknown): CodexSessionSummary[] | undefined {
  if (!Array.isArray(input)) return undefined;

  const sessions: CodexSessionSummary[] = [];
  for (const item of input) {
    const value = asRecord(item);
    if (!value) continue;

    const id = pickField<string>(value, 'id');
    const title = pickField<string>(value, 'title');
    const model = pickField<string>(value, 'model');
    const authModeRaw = pickField<unknown>(value, 'authMode', 'auth_mode');
    const authMode = normalizeAuthMode(authModeRaw);
    const lastUpdatedAt = pickField<string>(value, 'lastUpdatedAt', 'last_updated_at');

    if (
      typeof id !== 'string' ||
      typeof title !== 'string' ||
      typeof model !== 'string' ||
      authMode === undefined ||
      typeof lastUpdatedAt !== 'string'
    ) {
      continue;
    }

    sessions.push({
      id,
      title,
      model,
      authMode,
      lastUpdatedAt
    });
  }

  return sessions;
}

function normalizeRateLimits(input: unknown): CodexRateLimitState | undefined {
  const value = asRecord(input);
  if (!value) return undefined;

  const usedPercent = pickField<number>(value, 'usedPercent', 'used_percent');
  const limitLabel = pickField<string>(value, 'limitLabel', 'limit_label');
  const resetsAt = pickField<string | null>(value, 'resetsAt', 'resets_at');
  if (typeof usedPercent !== 'number') return undefined;
  if (typeof limitLabel !== 'string') return undefined;
  if (!(typeof resetsAt === 'string' || resetsAt === null)) return undefined;

  return {
    usedPercent,
    limitLabel,
    resetsAt
  };
}

function normalizeWorkspace(input: unknown): CodexWorkspaceSummary | null | undefined {
  if (input === null) return null;
  const value = asRecord(input);
  if (!value) return undefined;

  const root = pickField<string>(value, 'root');
  const fileCount = pickField<number>(value, 'fileCount', 'file_count');
  const directoryCount = pickField<number>(value, 'directoryCount', 'directory_count');
  const writable = pickField<boolean>(value, 'writable');
  if (typeof root !== 'string') return undefined;
  if (typeof fileCount !== 'number') return undefined;
  if (typeof directoryCount !== 'number') return undefined;
  if (typeof writable !== 'boolean') return undefined;

  return {
    root,
    fileCount,
    directoryCount,
    writable
  };
}

function normalizeThreadMessage(input: unknown): CodexThreadMessage | null {
  const value = asRecord(input);
  if (!value) return null;

  const id = pickField<string>(value, 'id');
  const role = pickField<string>(value, 'role');
  const content = pickField<string>(value, 'content');
  const createdAt = pickField<string>(value, 'createdAt', 'created_at');
  if (
    typeof id !== 'string' ||
    typeof role !== 'string' ||
    typeof content !== 'string' ||
    typeof createdAt !== 'string'
  ) {
    return null;
  }

  if (role !== 'user' && role !== 'assistant' && role !== 'system' && role !== 'tool') {
    return null;
  }

  return {
    id,
    role,
    content,
    createdAt
  };
}

function normalizeThread(input: unknown): CodexThreadSummary | null | undefined {
  if (input === null) return null;
  const value = asRecord(input);
  if (!value) return undefined;

  const id = pickField<string>(value, 'id');
  const title = pickField<string>(value, 'title');
  const updatedAt = pickField<string>(value, 'updatedAt', 'updated_at');
  const rawMessages = pickField<unknown>(value, 'messages');
  if (typeof id !== 'string' || typeof title !== 'string' || typeof updatedAt !== 'string') {
    return undefined;
  }

  const messages: CodexThreadMessage[] = Array.isArray(rawMessages)
    ? rawMessages
        .map((message) => normalizeThreadMessage(message))
        .filter((message): message is CodexThreadMessage => Boolean(message))
    : [];

  return {
    id,
    title,
    updatedAt,
    messages
  };
}

function normalizeDiffs(input: unknown): CodexDiffSummary[] | undefined {
  if (!Array.isArray(input)) return undefined;
  return input.filter((item) => typeof item === 'object' && item !== null) as CodexDiffSummary[];
}

function resolveWorkbenchStatusUrl(env: CodexBackendEnv): string | null {
  const explicitBaseUrl = env.CODEX_APP_SERVER_BASE_URL?.trim();
  if (explicitBaseUrl) {
    return new URL(env.CODEX_APP_SERVER_WORKBENCH_STATUS_PATH, `${explicitBaseUrl}/`).toString();
  }

  const healthUrl = env.CODEX_APP_SERVER_HEALTH_URL?.trim();
  if (!healthUrl) return null;

  try {
    const parsed = new URL(healthUrl);
    const base = `${parsed.protocol}//${parsed.host}`;
    return new URL(env.CODEX_APP_SERVER_WORKBENCH_STATUS_PATH, `${base}/`).toString();
  } catch {
    return null;
  }
}

function resolveWorkbenchSessionsUrl(env: CodexBackendEnv): string | null {
  const explicitBaseUrl = env.CODEX_APP_SERVER_BASE_URL?.trim();
  if (explicitBaseUrl) {
    return new URL(env.CODEX_APP_SERVER_WORKBENCH_SESSIONS_PATH, `${explicitBaseUrl}/`).toString();
  }

  const healthUrl = env.CODEX_APP_SERVER_HEALTH_URL?.trim();
  if (!healthUrl) return null;

  try {
    const parsed = new URL(healthUrl);
    const base = `${parsed.protocol}//${parsed.host}`;
    return new URL(env.CODEX_APP_SERVER_WORKBENCH_SESSIONS_PATH, `${base}/`).toString();
  } catch {
    return null;
  }
}

function resolveDataNode(payload: Record<string, unknown>): Record<string, unknown> | null {
  const data = asRecord(pickField<unknown>(payload, 'data', 'workbench', 'snapshot'));
  if (data) return data;
  return payload;
}

export function createCodexAppServerBridge(env: CodexBackendEnv): CodexAppServerBridge {
  const statusUrl = resolveWorkbenchStatusUrl(env);
  const sessionsUrl = resolveWorkbenchSessionsUrl(env);

  async function fetchWorkbenchPatch(): Promise<CodexWorkbenchSnapshotPatch | null> {
    if (!statusUrl) return null;

    try {
      const response = await fetch(statusUrl, {
        method: 'GET',
        signal: AbortSignal.timeout(env.CODEX_APP_SERVER_FETCH_TIMEOUT_MS)
      });
      if (!response.ok) return null;

      const payload = asRecord(await response.json());
      if (!payload) return null;
      const payloadData = resolveDataNode(payload);
      if (!payloadData) return null;

      const patch: CodexWorkbenchSnapshotPatch = {};

      const statusLabel = pickField<string>(payloadData, 'statusLabel', 'status_label');
      if (typeof statusLabel === 'string') patch.statusLabel = statusLabel;

      const authMode = normalizeAuthMode(pickField<unknown>(payloadData, 'authMode', 'auth_mode'));
      if (authMode !== undefined) patch.authMode = authMode;

      const normalizedRateLimits = normalizeRateLimits(
        pickField<unknown>(payloadData, 'rateLimits', 'rate_limits')
      );
      if (normalizedRateLimits) patch.rateLimits = normalizedRateLimits;

      const normalizedWorkspace = normalizeWorkspace(pickField<unknown>(payloadData, 'workspace'));
      if (normalizedWorkspace !== undefined) patch.workspace = normalizedWorkspace;

      const sessions = normalizeSessions(pickField<unknown>(payloadData, 'sessions'));
      if (sessions) patch.sessions = sessions;

      const normalizedDiffs = normalizeDiffs(
        pickField<unknown>(payloadData, 'pendingDiffs', 'pending_diffs')
      );
      if (normalizedDiffs) patch.pendingDiffs = normalizedDiffs;

      const normalizedThread = normalizeThread(
        pickField<unknown>(payloadData, 'activeThread', 'active_thread')
      );
      if (normalizedThread !== undefined) patch.activeThread = normalizedThread;

      return patch;
    } catch {
      return null;
    }
  }

  async function upsertSession(
    session: CodexSessionSummary
  ): Promise<CodexUpsertSessionResponse | null> {
    if (!sessionsUrl) return null;

    try {
      const response = await fetch(sessionsUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ session }),
        signal: AbortSignal.timeout(env.CODEX_APP_SERVER_FETCH_TIMEOUT_MS)
      });

      if (!response.ok) return null;
      const payload = asRecord(await response.json());
      if (!payload) return null;

      const sessionNode = asRecord(pickField<unknown>(payload, 'session'));
      if (!sessionNode) return null;

      const normalizedSession = normalizeSessions([sessionNode])?.[0];
      if (!normalizedSession) return null;

      return {
        ok: true,
        session: normalizedSession
      };
    } catch {
      return null;
    }
  }

  return {
    fetchWorkbenchPatch,
    upsertSession
  };
}

