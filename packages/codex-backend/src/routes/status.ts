import type { FastifyInstance } from 'fastify';
import { CODEX_WORKBENCH_STATUS_PATH } from '@luxicode/codex-shared';
import { getWorkbenchStatus } from '../services/status-service';
import type { CodexWorkbenchState } from '../services/workbench-state';

export async function registerStatusRoute(
  app: FastifyInstance,
  state: CodexWorkbenchState
): Promise<void> {
  app.get(CODEX_WORKBENCH_STATUS_PATH, async () => getWorkbenchStatus(state));
}

