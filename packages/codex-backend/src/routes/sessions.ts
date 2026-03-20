import { CODEX_WORKBENCH_SESSIONS_PATH } from '@luxicode/codex-shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { CodexWorkbenchState } from '../services/workbench-state';

const authModeSchema = z.union([
  z.literal('chatgpt'),
  z.literal('apikey'),
  z.literal('chatgptAuthTokens'),
  z.null()
]);

const sessionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  authMode: authModeSchema,
  model: z.string().min(1),
  lastUpdatedAt: z.string().min(1)
});

const upsertSessionBodySchema = z.object({
  session: sessionSchema
});

export async function registerSessionsRoute(
  app: FastifyInstance,
  state: CodexWorkbenchState
): Promise<void> {
  app.post(CODEX_WORKBENCH_SESSIONS_PATH, async (request, reply) => {
    const parsedBody = upsertSessionBodySchema.safeParse(request.body);
    if (!parsedBody.success) {
      return reply.code(400).send({
        ok: false,
        error: 'invalid_body'
      });
    }

    return await state.upsertSession(parsedBody.data.session);
  });
}

