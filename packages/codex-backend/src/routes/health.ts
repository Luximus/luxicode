import type { FastifyInstance } from 'fastify';
import { CODEX_HEALTH_PATH } from '@luxicode/codex-shared';

export async function registerHealthRoute(app: FastifyInstance): Promise<void> {
  app.get(CODEX_HEALTH_PATH, async () => ({ ok: true }));
}

