import {
  CODEX_APP_SERVER_START_PATH,
  CODEX_APP_SERVER_STATUS_PATH,
  CODEX_APP_SERVER_STOP_PATH
} from '@luxicode/codex-shared';
import type { FastifyInstance } from 'fastify';
import type { CodexAppServerManager } from '../services/codex-app-server-manager';

export async function registerAppServerRoutes(
  app: FastifyInstance,
  manager: CodexAppServerManager
): Promise<void> {
  app.get(CODEX_APP_SERVER_STATUS_PATH, async () => manager.getStatus());

  app.post(CODEX_APP_SERVER_START_PATH, async () => manager.start());

  app.post(CODEX_APP_SERVER_STOP_PATH, async () => manager.stop());
}

