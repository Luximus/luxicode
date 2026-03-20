import {
  CODEX_WORKBENCH_AUTH_APIKEY_PATH,
  CODEX_WORKBENCH_AUTH_CHATGPT_START_PATH,
  CODEX_WORKBENCH_AUTH_STATUS_PATH,
  type CodexAuthStatusResponse,
  type CodexSetApiKeyRequest,
  type CodexSetApiKeyResponse,
  type CodexStartChatgptLoginResponse
} from '@luxicode/codex-shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { CodexBackendEnv } from '../config/env';
import type { CodexAppServerAuthBridge } from '../services/codex-app-server-auth-bridge';
import type { CodexAppServerManager } from '../services/codex-app-server-manager';
import type { CodexWorkbenchState } from '../services/workbench-state';

const setApiKeySchema = z.object({
  apiKey: z.string().min(1)
});

function createLocalStatus(
  env: CodexBackendEnv,
  manager: CodexAppServerManager
): CodexAuthStatusResponse {
  const runtime = manager.getStatus().appServer;
  const connected = runtime.status === 'running';
  return {
    ok: true,
    authMode: env.CODEX_DEFAULT_AUTH_MODE,
    connected,
    loginUrl: null,
    provider: 'local',
    message: connected
      ? 'Using local fallback status while runtime auth endpoint is unavailable.'
      : 'Runtime auth endpoint unavailable. Local fallback status is disconnected.'
  };
}

function createLocalChatgptStartResponse(): CodexStartChatgptLoginResponse {
  return {
    ok: true,
    started: true,
    authMode: 'chatgpt',
    loginUrl: null,
    provider: 'local',
    message: 'Local fallback acknowledged ChatGPT login start request.'
  };
}

function createLocalApiKeyResponse(): CodexSetApiKeyResponse {
  return {
    ok: true,
    configured: true,
    authMode: 'apikey',
    provider: 'local',
    message: 'Local fallback acknowledged API key setup request.'
  };
}

export async function registerAuthRoutes(
  app: FastifyInstance,
  env: CodexBackendEnv,
  manager: CodexAppServerManager,
  authBridge: CodexAppServerAuthBridge,
  state: CodexWorkbenchState
): Promise<void> {
  app.get(CODEX_WORKBENCH_AUTH_STATUS_PATH, async () => {
    const runtimeStatus = await authBridge.getStatus();
    const response = runtimeStatus ?? createLocalStatus(env, manager);
    state.setAuthMode(response.authMode);
    return response;
  });

  app.post(CODEX_WORKBENCH_AUTH_CHATGPT_START_PATH, async () => {
    const runtimeResponse = await authBridge.startChatgptLogin();
    const response = runtimeResponse ?? createLocalChatgptStartResponse();
    state.setAuthMode(response.authMode);
    return response;
  });

  app.post(CODEX_WORKBENCH_AUTH_APIKEY_PATH, async (request, reply) => {
    const parseResult = setApiKeySchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply
        .status(400)
        .send({ ok: false, error: 'Invalid payload. Expected { apiKey: string }.' });
    }

    const payload = parseResult.data as CodexSetApiKeyRequest;
    const runtimeResponse = await authBridge.setApiKey(payload.apiKey);
    const response = runtimeResponse ?? createLocalApiKeyResponse();
    state.setAuthMode(response.authMode);
    return response;
  });
}

