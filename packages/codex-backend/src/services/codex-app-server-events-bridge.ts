import type { CodexBackendEnv } from '../config/env';

export interface CodexAppServerEventsConnection {
  response: Response;
  url: string;
  close: () => void;
}

export interface CodexAppServerEventsBridge {
  connect(): Promise<CodexAppServerEventsConnection | null>;
}

function resolveEventsUrl(env: CodexBackendEnv): string | null {
  const explicit = env.CODEX_APP_SERVER_EVENTS_URL?.trim();
  if (explicit) return explicit;

  const baseUrl = env.CODEX_APP_SERVER_BASE_URL?.trim();
  if (baseUrl) {
    return new URL(env.CODEX_APP_SERVER_EVENTS_PATH, `${baseUrl}/`).toString();
  }

  const healthUrl = env.CODEX_APP_SERVER_HEALTH_URL?.trim();
  if (!healthUrl) return null;

  try {
    const parsed = new URL(healthUrl);
    const root = `${parsed.protocol}//${parsed.host}`;
    return new URL(env.CODEX_APP_SERVER_EVENTS_PATH, `${root}/`).toString();
  } catch {
    return null;
  }
}

export function createCodexAppServerEventsBridge(env: CodexBackendEnv): CodexAppServerEventsBridge {
  const eventsUrl = resolveEventsUrl(env);

  async function connect(): Promise<CodexAppServerEventsConnection | null> {
    if (!eventsUrl) return null;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      controller.abort();
    }, env.CODEX_APP_SERVER_EVENTS_CONNECT_TIMEOUT_MS);

    try {
      const response = await fetch(eventsUrl, {
        method: 'GET',
        headers: {
          Accept: 'text/event-stream'
        },
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      if (!response.ok || !response.body) {
        controller.abort();
        return null;
      }

      return {
        response,
        url: eventsUrl,
        close: () => controller.abort()
      };
    } catch {
      clearTimeout(timeoutId);
      controller.abort();
      return null;
    }
  }

  return {
    connect
  };
}
