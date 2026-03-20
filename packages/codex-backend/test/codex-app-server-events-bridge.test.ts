import assert from 'node:assert/strict';
import { test } from 'node:test';
import http from 'node:http';
import type { CodexBackendEnv } from '../src/config/env';
import { createCodexAppServerEventsBridge } from '../src/services/codex-app-server-events-bridge';

function makeEnv(overrides: Partial<CodexBackendEnv> = {}): CodexBackendEnv {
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
    CODEX_APP_SERVER_BASE_URL: undefined,
    CODEX_APP_SERVER_WORKBENCH_STATUS_PATH: '/api/workbench/status',
    CODEX_APP_SERVER_WORKBENCH_SESSIONS_PATH: '/api/workbench/sessions',
    CODEX_APP_SERVER_WORKBENCH_CHAT_PATH: '/api/workbench/chat',
    CODEX_APP_SERVER_AUTH_STATUS_PATH: '/api/workbench/auth/status',
    CODEX_APP_SERVER_AUTH_CHATGPT_START_PATH: '/api/workbench/auth/chatgpt/start',
    CODEX_APP_SERVER_AUTH_APIKEY_PATH: '/api/workbench/auth/apikey',
    CODEX_APP_SERVER_FETCH_TIMEOUT_MS: 1200,
    CODEX_APP_SERVER_EVENTS_URL: undefined,
    CODEX_APP_SERVER_EVENTS_PATH: '/api/workbench/events',
    CODEX_APP_SERVER_EVENTS_CONNECT_TIMEOUT_MS: 1000,
    CODEX_APP_SERVER_HEALTH_URL: undefined,
    CODEX_APP_SERVER_HEALTH_TIMEOUT_MS: 5000,
    CODEX_APP_SERVER_HEALTH_INTERVAL_MS: 250,
    CODEX_CORS_ORIGIN: 'http://localhost:4321',
    CODEX_SANDBOX_MODE: 'workspace-write',
    CODEX_APPROVAL_POLICY: 'never',
    OPENAI_API_KEY: undefined,
    ...overrides
  };
}

test('events bridge returns null when no source URL is configured', async () => {
  const bridge = createCodexAppServerEventsBridge(makeEnv());
  const connection = await bridge.connect();
  assert.equal(connection, null);
});

test('events bridge connects and streams SSE from explicit URL', async () => {
  const server = http.createServer((_, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      Connection: 'keep-alive'
    });
    res.write('data: {"type":"agent.status","status":"ready"}\n\n');
    setTimeout(() => res.end(), 50);
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  const bridge = createCodexAppServerEventsBridge(
    makeEnv({
      CODEX_APP_SERVER_EVENTS_URL: `http://127.0.0.1:${address.port}/events`
    })
  );

  const connection = await bridge.connect();
  assert.ok(connection);
  assert.ok(connection.response.body);

  const reader = connection.response.body.getReader();
  const firstChunk = await reader.read();
  assert.equal(firstChunk.done, false);
  assert.match(Buffer.from(firstChunk.value ?? []).toString('utf8'), /agent\.status/);

  connection.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});
