import assert from 'node:assert/strict';
import http from 'node:http';
import { test } from 'node:test';
import type { CodexBackendEnv } from '../src/config/env';
import { createCodexAppServerAuthBridge } from '../src/services/codex-app-server-auth-bridge';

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
    CODEX_APP_SERVER_FETCH_TIMEOUT_MS: 1200,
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

test('auth bridge maps getStatus payload', async () => {
  const server = http.createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/api/workbench/auth/status') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          auth_mode: 'chatgpt_auth_tokens',
          connected: true,
          login_url: 'https://example.com/login',
          message: 'Connected'
        })
      );
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  const bridge = createCodexAppServerAuthBridge(makeEnv(`http://127.0.0.1:${address.port}`));
  const result = await bridge.getStatus();

  assert.ok(result);
  assert.equal(result?.authMode, 'chatgptAuthTokens');
  assert.equal(result?.connected, true);
  assert.equal(result?.loginUrl, 'https://example.com/login');
  assert.equal(result?.provider, 'runtime');

  await new Promise<void>((resolve) => server.close(() => resolve()));
});

test('auth bridge maps chatgpt start payload', async () => {
  const server = http.createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/api/workbench/auth/chatgpt/start') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          started: true,
          login_url: 'https://example.com/chatgpt-login',
          message: 'Started'
        })
      );
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  const bridge = createCodexAppServerAuthBridge(makeEnv(`http://127.0.0.1:${address.port}`));
  const result = await bridge.startChatgptLogin();

  assert.ok(result);
  assert.equal(result?.started, true);
  assert.equal(result?.authMode, 'chatgpt');
  assert.equal(result?.provider, 'runtime');
  assert.equal(result?.loginUrl, 'https://example.com/chatgpt-login');

  await new Promise<void>((resolve) => server.close(() => resolve()));
});

test('auth bridge maps api key setup payload and sends body', async () => {
  let seenApiKey: string | null = null;
  const server = http.createServer(async (req, res) => {
    if (req.method === 'POST' && req.url === '/api/workbench/auth/apikey') {
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        chunks.push(Buffer.from(chunk));
      }
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { apiKey?: string };
      seenApiKey = typeof body.apiKey === 'string' ? body.apiKey : null;

      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          configured: true,
          message: 'Configured'
        })
      );
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  const bridge = createCodexAppServerAuthBridge(makeEnv(`http://127.0.0.1:${address.port}`));
  const result = await bridge.setApiKey('sk-test-value');

  assert.ok(result);
  assert.equal(result?.configured, true);
  assert.equal(result?.authMode, 'apikey');
  assert.equal(result?.provider, 'runtime');
  assert.equal(seenApiKey, 'sk-test-value');

  await new Promise<void>((resolve) => server.close(() => resolve()));
});

test('auth bridge returns null when endpoint is unavailable', async () => {
  const bridge = createCodexAppServerAuthBridge(makeEnv('http://127.0.0.1:1'));
  assert.equal(await bridge.getStatus(), null);
  assert.equal(await bridge.startChatgptLogin(), null);
  assert.equal(await bridge.setApiKey('sk-test-value'), null);
});
