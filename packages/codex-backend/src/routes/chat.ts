import fs from 'node:fs/promises';
import path from 'node:path';
import {
  CODEX_WORKBENCH_CHAT_PATH,
  type CodexChatRequest,
  type CodexChatResponse
} from '@luxicode/codex-shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { CodexBackendEnv } from '../config/env';
import type { CodexAppServerChatBridge } from '../services/codex-app-server-chat-bridge';
import type { CodexLogStore } from '../services/codex-logs-store';
import type { RouteConfigStore } from '../services/route-config-store';

const chatSchema = z.object({
  prompt: z.string().min(1),
  threadId: z.string().optional(),
  model: z.string().min(1).max(120).optional(),
  effort: z.enum(['low', 'medium', 'high']).optional(),
  summary: z.enum(['auto', 'verbose', 'none']).optional(),
  includeApplyPatchTool: z.boolean().optional(),
  cwd: z.string().optional(),
  contextPaths: z.array(z.string()).max(40).optional()
});

function makeLocalReply(payload: CodexChatRequest): CodexChatResponse {
  const now = new Date().toISOString();
  const threadId = payload.threadId ?? 'thread_local_01';
  return {
    ok: true,
    threadId,
    provider: 'local',
    message: {
      id: `msg_local_${Date.now()}`,
      role: 'assistant',
      createdAt: now,
      content: `Recibido: "${payload.prompt}". Configura CODEX_APP_SERVER_BASE_URL o inicia codex app-server para usar runtime real.`
    }
  };
}

function normalizeRelativePath(input: unknown): string {
  if (typeof input !== 'string' || input.trim().length === 0) return '';
  const raw = input.replaceAll('\\', '/').trim();
  const normalized = path.posix.normalize(raw);
  if (normalized === '.' || normalized === '/') return '';
  return normalized.replace(/^\/+/, '');
}

function resolveScopedPath(root: string, relativePath: string, fileName: string): string {
  const absolute = path.resolve(root, relativePath || '.', fileName);
  const rel = path.relative(root, absolute);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error('Path is outside workspace root');
  }
  return absolute;
}

export async function registerChatRoute(
  app: FastifyInstance,
  bridge: CodexAppServerChatBridge,
  env: CodexBackendEnv,
  routeConfigStore: RouteConfigStore,
  logStore?: CodexLogStore
): Promise<void> {
  const workspaceRoot = routeConfigStore.workspaceRoot || env.CODEX_WORKSPACE_ROOT || process.cwd();

  app.post(CODEX_WORKBENCH_CHAT_PATH, async (request, reply) => {
    const parsed = chatSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ ok: false, error: 'Invalid payload. Expected { prompt, threadId? }' });
    }

    const payload = parsed.data as CodexChatRequest;
    const cwdPath = normalizeRelativePath(payload.cwd);

    let agentsContent = '';
    try {
      const agentsPath = resolveScopedPath(workspaceRoot, cwdPath, 'AGENTS.md');
      agentsContent = await fs.readFile(agentsPath, 'utf8');
      const currentConfig = routeConfigStore.getConfig(cwdPath);
      if (!currentConfig.agentsMd && agentsContent.trim().length > 0) {
        routeConfigStore.upsertConfig(cwdPath, { agentsMd: agentsContent });
      }
    } catch {}

    const payloadWithAgents: CodexChatRequest = {
      ...payload,
      prompt:
        agentsContent.trim().length > 0
          ? `Instrucciones AGENTS.md (ruta actual):\n${agentsContent}\n\nSolicitud del usuario:\n${payload.prompt}`
          : payload.prompt
    };

    const startedAt = Date.now();
    await logStore?.append({
      scope: 'chat',
      level: 'info',
      message: 'chat.request.received',
      meta: {
        threadId: payload.threadId ?? null,
        promptChars: payloadWithAgents.prompt.length,
        model: payload.model ?? null,
        effort: payload.effort ?? null,
        summary: payload.summary ?? null,
        includeApplyPatchTool: payload.includeApplyPatchTool ?? null,
        cwd: payload.cwd ?? null,
        contextPaths: payload.contextPaths ?? [],
        agentsIncluded: agentsContent.trim().length > 0
      }
    });

    try {
      const runtime = await bridge.sendPrompt(payloadWithAgents);
      const response = runtime ?? makeLocalReply(payloadWithAgents);
      await logStore?.append({
        scope: 'chat',
        level: 'info',
        message: 'chat.response.sent',
        meta: {
          provider: response.provider,
          threadId: response.threadId,
          responseChars: response.message.content.length,
          elapsedMs: Date.now() - startedAt
        }
      });
      return response;
    } catch (error) {
      await logStore?.append({
        scope: 'chat',
        level: 'error',
        message: 'chat.response.error',
        meta: {
          elapsedMs: Date.now() - startedAt,
          error: error instanceof Error ? error.message : String(error)
        }
      });
      return reply.status(500).send({ ok: false, error: 'Failed to send chat prompt' });
    }
  });
}
