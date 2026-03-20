import {
  CODEX_WORKBENCH_LOGS_PATH,
  type CodexWorkbenchLogsClearResponse,
  type CodexWorkbenchLogsResponse
} from '@luxicode/codex-shared';
import type { FastifyInstance } from 'fastify';
import type { CodexLogStore } from '../services/codex-logs-store';

function normalizeDateParam(input: unknown): string | undefined {
  if (typeof input !== 'string') return undefined;
  const date = input.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  return date;
}

export async function registerLogsRoute(app: FastifyInstance, store: CodexLogStore): Promise<void> {
  app.get(CODEX_WORKBENCH_LOGS_PATH, async (request) => {
    const query = (request.query ?? {}) as { date?: string };
    const requestedDate = normalizeDateParam(query.date);
    const today = new Date().toISOString().slice(0, 10);
    const date = requestedDate ?? today;
    const [entries, availableDates] = await Promise.all([store.readDay(date), store.listDates()]);

    const payload: CodexWorkbenchLogsResponse = {
      ok: true,
      date,
      availableDates,
      entries
    };
    return payload;
  });

  app.delete(CODEX_WORKBENCH_LOGS_PATH, async (request) => {
    const query = (request.query ?? {}) as { date?: string };
    const requestedDate = normalizeDateParam(query.date);
    const cleared = await store.clear(requestedDate);
    const payload: CodexWorkbenchLogsClearResponse = {
      ok: true,
      cleared
    };
    return payload;
  });
}

