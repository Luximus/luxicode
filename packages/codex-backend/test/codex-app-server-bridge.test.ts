import assert from 'node:assert/strict';
import { test } from 'node:test';
import http from 'node:http';
import type { CodexBackendEnv } from '../src/config/env';
import { createCodexAppServerBridge } from '../src/services/codex-app-server-bridge';

async function withJsonServer(
  responseBody: unknown,
  fn: (baseUrl: string) => Promise<void>
): Promise<void> {
  const server = http.createServer((_, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(responseBody));
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('Failed to read test server address');
  }

  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

function makeEnv(baseUrl: string): CodexBackendEnv {
  return {
    CODEX_AGENT_PORT: 4872,
    CODEX_AGENT_HOST: '127.0.0.1',
    CODEX_DEFAULT_MODEL: 'gpt-5.4',
    CODEX_DEFAULT_AUTH_MODE: 'chatgpt',
    CODEX_ALLOW_APIKEY_FALLBACK: true,
    CODEX_NETWORK_ACCESS: false,
    CODEX_APP_SERVER_COMMAND: 'codex',
    CODEX_APP_SERVER_SUBCOMMAND: 'app-server',
    CODEX_APP_SERVER_ARGS: '',
    CODEX_APP_SERVER_CWD: process.cwd(),
    CODEX_APP_SERVER_STDIO: 'pipe',
    CODEX_APP_SERVER_AUTOSTART: false,
    CODEX_APP_SERVER_STARTUP_TIMEOUT_MS: 1500,
    CODEX_APP_SERVER_BASE_URL: baseUrl,
    CODEX_APP_SERVER_WORKBENCH_STATUS_PATH: '/api/workbench/status',
    CODEX_APP_SERVER_WORKBENCH_SESSIONS_PATH: '/api/workbench/sessions',
    CODEX_APP_SERVER_WORKBENCH_CHAT_PATH: '/api/workbench/chat',
    CODEX_APP_SERVER_AUTH_STATUS_PATH: '/api/workbench/auth/status',
    CODEX_APP_SERVER_AUTH_CHATGPT_START_PATH: '/api/workbench/auth/chatgpt/start',
    CODEX_APP_SERVER_AUTH_APIKEY_PATH: '/api/workbench/auth/apikey',
    CODEX_APP_SERVER_FETCH_TIMEOUT_MS: 1000,
    CODEX_APP_SERVER_EVENTS_URL: undefined,
    CODEX_APP_SERVER_EVENTS_PATH: '/api/workbench/events',
    CODEX_APP_SERVER_EVENTS_CONNECT_TIMEOUT_MS: 1500,
    CODEX_APP_SERVER_HEALTH_URL: undefined,
    CODEX_APP_SERVER_HEALTH_TIMEOUT_MS: 5000,
    CODEX_APP_SERVER_HEALTH_INTERVAL_MS: 250,
    CODEX_CORS_ORIGIN: 'http://localhost:4321',
    CODEX_SANDBOX_MODE: 'workspace-write',
    CODEX_APPROVAL_POLICY: 'never',
    OPENAI_API_KEY: undefined
  };
}

test('bridge maps camelCase workbench payload', async () => {
  await withJsonServer(
    {
      data: {
        statusLabel: 'ready from runtime',
        authMode: 'chatgpt',
        rateLimits: { usedPercent: 55, limitLabel: 'runtime', resetsAt: null },
        workspace: {
          root: '/repo',
          fileCount: 11,
          directoryCount: 3,
          writable: true
        },
        sessions: [
          {
            id: 's1',
            title: 'Runtime session',
            authMode: 'chatgpt',
            model: 'gpt-5.4',
            lastUpdatedAt: '2026-03-19T12:00:00Z'
          }
        ]
      }
    },
    async (baseUrl) => {
      const bridge = createCodexAppServerBridge(makeEnv(baseUrl));
      const patch = await bridge.fetchWorkbenchPatch();
      assert.ok(patch);
      assert.equal(patch.statusLabel, 'ready from runtime');
      assert.equal(patch.authMode, 'chatgpt');
      assert.equal(patch.workspace?.root, '/repo');
      assert.equal(patch.sessions?.length, 1);
      assert.equal(patch.sessions?.[0]?.id, 's1');
    }
  );
});

test('bridge maps snake_case workbench payload shape', async () => {
  await withJsonServer(
    {
      snapshot: {
        status_label: 'ready snake',
        auth_mode: 'api_key',
        rate_limits: { used_percent: 21, limit_label: 'snake', resets_at: null },
        workspace: {
          root: '/snake',
          file_count: 8,
          directory_count: 2,
          writable: false
        },
        sessions: [
          {
            id: 's2',
            title: 'Snake session',
            auth_mode: 'chatgpt_auth_tokens',
            model: 'gpt-5.4-mini',
            last_updated_at: '2026-03-19T12:30:00Z'
          }
        ],
        active_thread: {
          id: 't1',
          title: 'Thread snake',
          updated_at: '2026-03-19T12:31:00Z',
          messages: [
            {
              id: 'm1',
              role: 'assistant',
              content: 'ok',
              created_at: '2026-03-19T12:31:00Z'
            }
          ]
        },
        pending_diffs: [
          {
            id: 'd1',
            title: 'Diff snake',
            files: [],
            updatedAt: '2026-03-19T12:31:00Z'
          }
        ]
      }
    },
    async (baseUrl) => {
      const bridge = createCodexAppServerBridge(makeEnv(baseUrl));
      const patch = await bridge.fetchWorkbenchPatch();
      assert.ok(patch);
      assert.equal(patch.statusLabel, 'ready snake');
      assert.equal(patch.authMode, 'apikey');
      assert.equal(patch.rateLimits?.usedPercent, 21);
      assert.equal(patch.workspace?.root, '/snake');
      assert.equal(patch.sessions?.[0]?.authMode, 'chatgptAuthTokens');
      assert.equal(patch.activeThread?.id, 't1');
      assert.equal(patch.pendingDiffs?.length, 1);
    }
  );
});

test('bridge returns null when endpoint is unavailable', async () => {
  const bridge = createCodexAppServerBridge(makeEnv('http://127.0.0.1:1'));
  const patch = await bridge.fetchWorkbenchPatch();
  assert.equal(patch, null);
});

test('bridge upserts session when upstream accepts session payload', async () => {
  const server = http.createServer(async (req, res) => {
    if (req.method !== 'POST' || req.url !== '/api/workbench/sessions') {
      res.writeHead(404);
      res.end();
      return;
    }

    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.from(chunk));
    }

    const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(
      JSON.stringify({
        ok: true,
        session: payload.session
      })
    );
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  const bridge = createCodexAppServerBridge(makeEnv(`http://127.0.0.1:${address.port}`));
  const result = await bridge.upsertSession({
    id: 's-upsert',
    title: 'Upsert session',
    authMode: 'chatgpt',
    model: 'gpt-5.4',
    lastUpdatedAt: '2026-03-19T13:00:00Z'
  });

  assert.ok(result);
  assert.equal(result?.ok, true);
  assert.equal(result?.session.id, 's-upsert');

  await new Promise<void>((resolve) => server.close(() => resolve()));
});
