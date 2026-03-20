import Fastify from 'fastify';
import { registerAuthRoutes } from './routes/auth';
import { registerChatRoute } from './routes/chat';
import { registerHealthRoute } from './routes/health';
import { registerRuntimePolicyRoute } from './routes/runtime-policy';
import { registerStatusRoute } from './routes/status';
import { registerWorkbenchEventsRoute } from './routes/events';
import { registerSessionsRoute } from './routes/sessions';
import { registerAppServerRoutes } from './routes/app-server';
import { registerFilesRoute } from './routes/files';
import { registerConsoleRoutes } from './routes/console';
import { registerLogsRoute } from './routes/logs';
import { registerConfigRoute } from './routes/config';
import { readCodexBackendEnv, type CodexBackendEnv } from './config/env';
import { createCodexAppServerAuthBridge } from './services/codex-app-server-auth-bridge';
import { createCodexAppServerEventsBridge } from './services/codex-app-server-events-bridge';
import { createCodexAppServerChatBridge } from './services/codex-app-server-chat-bridge';
import { createCodexAppServerBridge } from './services/codex-app-server-bridge';
import { createCodexAppServerManager } from './services/codex-app-server-manager';
import { createCodexLogStore } from './services/codex-logs-store';
import { createRouteConfigStore } from './services/route-config-store';
import { createCodexWorkbenchState } from './services/workbench-state';

export * from './config/env';
export * from './contracts/http';
export * from './services/codex-app-server-auth-bridge';
export * from './services/codex-app-server-bridge';
export * from './services/codex-app-server-chat-bridge';
export * from './services/codex-app-server-events-bridge';
export * from './services/codex-app-server-manager';
export * from './services/codex-logs-store';
export * from './services/route-config-store';
export * from './services/status-service';
export * from './services/workbench-state';
export * from './storage/in-memory-session-store';

export interface CreateCodexAgentServerOptions {
  env?: CodexBackendEnv;
}

function resolveCorsOriginHeader(configuredOrigin: string, requestOrigin: string | undefined): string {
  if (configuredOrigin.trim() === '*') {
    return '*';
  }

  const allowedOrigins = configuredOrigin
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

  if (requestOrigin && allowedOrigins.includes(requestOrigin)) {
    return requestOrigin;
  }

  return allowedOrigins[0] ?? 'http://localhost:4321';
}

export function createCodexAgentServer(options: CreateCodexAgentServerOptions = {}) {
  const env = options.env ?? readCodexBackendEnv();
  const appServerAuthBridge = createCodexAppServerAuthBridge(env);
  const appServerChatBridge = createCodexAppServerChatBridge(env);
  const appServerEventsBridge = createCodexAppServerEventsBridge(env);
  const appServerBridge = createCodexAppServerBridge(env);
  const state = createCodexWorkbenchState(env, appServerBridge);
  const appServerManager = createCodexAppServerManager(env);
  const logStore = createCodexLogStore(env);
  const routeConfigStore = createRouteConfigStore(env);
  const app = Fastify({ logger: true });

  app.addHook('onRequest', async (request, reply) => {
    const requestOrigin = typeof request.headers.origin === 'string' ? request.headers.origin : undefined;
    reply.header('Access-Control-Allow-Origin', resolveCorsOriginHeader(env.CODEX_CORS_ORIGIN, requestOrigin));
    reply.header('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
    reply.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    reply.header('Vary', 'Origin');

    if (request.method === 'OPTIONS') {
      return reply.status(204).send();
    }
  });

  void registerHealthRoute(app);
  void registerStatusRoute(app, state);
  void registerRuntimePolicyRoute(app, env);
  void registerChatRoute(app, appServerChatBridge, env, routeConfigStore, logStore);
  void registerFilesRoute(app, env);
  void registerConfigRoute(app, routeConfigStore);
  void registerConsoleRoutes(app, env, logStore);
  void registerLogsRoute(app, logStore);
  void registerWorkbenchEventsRoute(app, state, appServerEventsBridge);
  void registerSessionsRoute(app, state);
  void registerAppServerRoutes(app, appServerManager);
  void registerAuthRoutes(app, env, appServerManager, appServerAuthBridge, state);

  if (env.CODEX_APP_SERVER_AUTOSTART) {
    void appServerManager.start();
  }

  return app;
}

export async function startCodexAgentServer() {
  const env = readCodexBackendEnv();
  const app = createCodexAgentServer({ env });

  await app.listen({
    host: env.CODEX_AGENT_HOST,
    port: env.CODEX_AGENT_PORT
  });

  return { app, env };
}
