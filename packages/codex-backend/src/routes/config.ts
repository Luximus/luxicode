import fs from 'node:fs/promises';
import path from 'node:path';
import {
  CODEX_WORKBENCH_CONFIG_PATH,
  type CodexWorkbenchConfigResponse,
  type CodexWorkbenchConfigUpsertRequest
} from '@luxicode/codex-shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { RouteConfigStore } from '../services/route-config-store';

const upsertSchema = z.object({
  path: z.string(),
  model: z.string().min(1).max(120).optional(),
  effort: z.enum(['low', 'medium', 'high']).optional(),
  summary: z.enum(['auto', 'verbose', 'none']).optional(),
  includeApplyPatchTool: z.boolean().optional(),
  agentsMd: z.string().optional()
});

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
  if (rel.startsWith('..') || path.isAbsolute(rel)) throw new Error('Path is outside workspace root');
  return absolute;
}

export async function registerConfigRoute(app: FastifyInstance, store: RouteConfigStore): Promise<void> {
  app.get(CODEX_WORKBENCH_CONFIG_PATH, async (request, reply) => {
    const query = (request.query as { path?: string } | undefined) ?? {};
    const routePath = normalizeRelativePath(query.path);
    const config = store.getConfig(routePath);
    const agentsPath = resolveScopedPath(store.workspaceRoot, routePath, 'AGENTS.md');
    try {
      const fileContent = await fs.readFile(agentsPath, 'utf8');
      if (!config.agentsMd && fileContent.trim().length > 0) {
        const updated = store.upsertConfig(routePath, { agentsMd: fileContent });
        return { ok: true, config: updated } satisfies CodexWorkbenchConfigResponse;
      }
    } catch {}
    return { ok: true, config } satisfies CodexWorkbenchConfigResponse;
  });

  app.put(CODEX_WORKBENCH_CONFIG_PATH, async (request, reply) => {
    const parsed = upsertSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ ok: false, error: 'Invalid payload' });
    }
    const payload = parsed.data as CodexWorkbenchConfigUpsertRequest;
    const routePath = normalizeRelativePath(payload.path);
    const next = store.upsertConfig(routePath, {
      model: payload.model,
      effort: payload.effort,
      summary: payload.summary,
      includeApplyPatchTool: payload.includeApplyPatchTool,
      agentsMd: payload.agentsMd
    });

    if (typeof payload.agentsMd === 'string') {
      const agentsPath = resolveScopedPath(store.workspaceRoot, routePath, 'AGENTS.md');
      await fs.mkdir(path.dirname(agentsPath), { recursive: true });
      await fs.writeFile(agentsPath, payload.agentsMd, 'utf8');
    }

    return { ok: true, config: next } satisfies CodexWorkbenchConfigResponse;
  });
}
