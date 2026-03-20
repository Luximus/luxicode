import type {
  CodexAuthMode,
  CodexAuthStatusResponse,
  CodexSetApiKeyResponse,
  CodexStartChatgptLoginResponse
} from '@luxicode/codex-shared';
import type { CodexBackendEnv } from '../config/env';

export interface CodexAppServerAuthBridge {
  getStatus(): Promise<CodexAuthStatusResponse | null>;
  startChatgptLogin(): Promise<CodexStartChatgptLoginResponse | null>;
  setApiKey(apiKey: string): Promise<CodexSetApiKeyResponse | null>;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function normalizeAuthMode(value: unknown): CodexAuthMode | undefined {
  if (value === null) return null;
  if (value === 'chatgpt' || value === 'apikey' || value === 'chatgptAuthTokens') return value;
  if (value === 'api_key') return 'apikey';
  if (value === 'chatgpt_auth_tokens') return 'chatgptAuthTokens';
  return undefined;
}

function resolveUrl(env: CodexBackendEnv, path: string): string | null {
  const base = env.CODEX_APP_SERVER_BASE_URL?.trim();
  if (base) {
    return new URL(path, `${base}/`).toString();
  }

  const health = env.CODEX_APP_SERVER_HEALTH_URL?.trim();
  if (!health) return null;

  try {
    const parsed = new URL(health);
    const root = `${parsed.protocol}//${parsed.host}`;
    return new URL(path, `${root}/`).toString();
  } catch {
    return null;
  }
}

export function createCodexAppServerAuthBridge(env: CodexBackendEnv): CodexAppServerAuthBridge {
  const statusUrl = resolveUrl(env, env.CODEX_APP_SERVER_AUTH_STATUS_PATH);
  const chatgptStartUrl = resolveUrl(env, env.CODEX_APP_SERVER_AUTH_CHATGPT_START_PATH);
  const apikeyUrl = resolveUrl(env, env.CODEX_APP_SERVER_AUTH_APIKEY_PATH);

  async function getStatus(): Promise<CodexAuthStatusResponse | null> {
    if (!statusUrl) return null;
    try {
      const response = await fetch(statusUrl, {
        method: 'GET',
        signal: AbortSignal.timeout(env.CODEX_APP_SERVER_FETCH_TIMEOUT_MS)
      });
      if (!response.ok) return null;

      const payload = asRecord(await response.json());
      if (!payload) return null;
      const authMode = normalizeAuthMode(payload.authMode ?? payload.auth_mode);
      const connected = payload.connected;
      const loginUrl = payload.loginUrl ?? payload.login_url;
      const message = payload.message;
      if (authMode === undefined || typeof connected !== 'boolean') return null;

      return {
        ok: true,
        authMode,
        connected,
        loginUrl: typeof loginUrl === 'string' ? loginUrl : null,
        provider: 'runtime',
        message: typeof message === 'string' ? message : null
      };
    } catch {
      return null;
    }
  }

  async function startChatgptLogin(): Promise<CodexStartChatgptLoginResponse | null> {
    if (!chatgptStartUrl) return null;
    try {
      const response = await fetch(chatgptStartUrl, {
        method: 'POST',
        signal: AbortSignal.timeout(env.CODEX_APP_SERVER_FETCH_TIMEOUT_MS)
      });
      if (!response.ok) return null;

      const payload = asRecord(await response.json());
      if (!payload) return null;
      const started = payload.started;
      const loginUrl = payload.loginUrl ?? payload.login_url;
      const message = payload.message;
      if (typeof started !== 'boolean') return null;

      return {
        ok: true,
        started,
        authMode: 'chatgpt',
        loginUrl: typeof loginUrl === 'string' ? loginUrl : null,
        provider: 'runtime',
        message: typeof message === 'string' ? message : null
      };
    } catch {
      return null;
    }
  }

  async function setApiKey(apiKey: string): Promise<CodexSetApiKeyResponse | null> {
    if (!apikeyUrl) return null;
    try {
      const response = await fetch(apikeyUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ apiKey }),
        signal: AbortSignal.timeout(env.CODEX_APP_SERVER_FETCH_TIMEOUT_MS)
      });
      if (!response.ok) return null;

      const payload = asRecord(await response.json());
      if (!payload) return null;
      const configured = payload.configured;
      const message = payload.message;
      if (typeof configured !== 'boolean') return null;

      return {
        ok: true,
        configured,
        authMode: 'apikey',
        provider: 'runtime',
        message: typeof message === 'string' ? message : null
      };
    } catch {
      return null;
    }
  }

  return {
    getStatus,
    startChatgptLogin,
    setApiKey
  };
}

