import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CodexBackendEnv } from '../src/config/env';
import { createCodexAppServerManager } from '../src/services/codex-app-server-manager';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturePath = path.join(__dirname, 'fixtures', 'fake-app-server.mjs');

async function getFreePort(): Promise<number> {
  return await new Promise((resolve, reject) => {
    const server = createServer();
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        server.close();
        reject(new Error('Failed to acquire free port'));
        return;
      }

      const { port } = address;
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(port);
      });
    });
  });
}

function makeEnv(overrides: Partial<CodexBackendEnv> = {}): CodexBackendEnv {
  return {
    CODEX_AGENT_PORT: 4872,
    CODEX_AGENT_HOST: '127.0.0.1',
    CODEX_DEFAULT_MODEL: 'gpt-5.4',
    CODEX_DEFAULT_AUTH_MODE: 'chatgpt',
    CODEX_ALLOW_APIKEY_FALLBACK: true,
    CODEX_NETWORK_ACCESS: false,
    CODEX_APP_SERVER_COMMAND: process.execPath,
    CODEX_APP_SERVER_SUBCOMMAND: '',
    CODEX_APP_SERVER_ARGS: `"${fixturePath}"`,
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
    CODEX_APP_SERVER_EVENTS_CONNECT_TIMEOUT_MS: 1500,
    CODEX_APP_SERVER_HEALTH_URL: undefined,
    CODEX_APP_SERVER_HEALTH_TIMEOUT_MS: 5000,
    CODEX_APP_SERVER_HEALTH_INTERVAL_MS: 100,
    CODEX_CORS_ORIGIN: 'http://localhost:4321',
    CODEX_SANDBOX_MODE: 'workspace-write',
    CODEX_APPROVAL_POLICY: 'never',
    OPENAI_API_KEY: undefined,
    ...overrides
  };
}

test('starts and stops app server successfully without health probe', { concurrency: false }, async () => {
  const manager = createCodexAppServerManager(
    makeEnv({
      CODEX_APP_SERVER_ARGS: `"${fixturePath}"`,
      OPENAI_API_KEY: 'test-key'
    })
  );

  const started = await manager.start();
  assert.equal(started.appServer.status, 'running');
  assert.equal(started.appServer.authMode, 'chatgpt');
  assert.ok(started.appServer.pid);

  const stopped = await manager.stop();
  assert.equal(stopped.appServer.status, 'stopped');
});

test('falls back to chatgpt mode when apikey mode preconditions fail', { concurrency: false }, async () => {
  const manager = createCodexAppServerManager(
    makeEnv({
      CODEX_APP_SERVER_ARGS: `"${fixturePath}"`,
      OPENAI_API_KEY: undefined,
      CODEX_ALLOW_APIKEY_FALLBACK: true,
      CODEX_DEFAULT_AUTH_MODE: 'apikey',
      CODEX_APP_SERVER_CWD: process.cwd()
    })
  );

  try {
    const started = await manager.start();
    assert.equal(started.appServer.status, 'running');
    assert.equal(started.appServer.authMode, 'chatgpt');
  } finally {
    await manager.stop();
  }
});

test('reports error when health probe does not become ready', { concurrency: false }, async () => {
  const freePort = await getFreePort();
  const manager = createCodexAppServerManager(
    makeEnv({
      CODEX_APP_SERVER_ARGS: `"${fixturePath}"`,
      CODEX_APP_SERVER_HEALTH_URL: `http://127.0.0.1:${freePort}/health`,
      CODEX_APP_SERVER_HEALTH_TIMEOUT_MS: 600,
      CODEX_APP_SERVER_HEALTH_INTERVAL_MS: 100
    })
  );

  const started = await manager.start();
  assert.equal(started.appServer.status, 'error');
  assert.match(started.appServer.lastError ?? '', /health check timeout/i);
});

test('uses health probe and reaches running when probe is available', { concurrency: false }, async () => {
  const freePort = await getFreePort();
  const manager = createCodexAppServerManager(
    makeEnv({
      CODEX_APP_SERVER_ARGS: `"${fixturePath}"`,
      CODEX_APP_SERVER_HEALTH_URL: `http://127.0.0.1:${freePort}/health`,
      CODEX_APP_SERVER_HEALTH_TIMEOUT_MS: 2000,
      CODEX_APP_SERVER_HEALTH_INTERVAL_MS: 100
    })
  );

  process.env.FAKE_HEALTH_PORT = String(freePort);
  process.env.FAKE_HEALTH_PATH = '/health';
  try {
    const started = await manager.start();
    assert.equal(started.appServer.status, 'running');
    assert.ok(started.appServer.pid);
  } finally {
    delete process.env.FAKE_HEALTH_PORT;
    delete process.env.FAKE_HEALTH_PATH;
    await manager.stop();
  }
});
