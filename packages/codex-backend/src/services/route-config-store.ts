import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { CodexWorkbenchRouteConfig } from '@luxicode/codex-shared';
import type { CodexBackendEnv } from '../config/env';

const DEFAULT_MODEL = 'gpt-5.4';
const DEFAULT_EFFORT = 'medium';
const DEFAULT_SUMMARY = 'auto';
const DEFAULT_APPLY_PATCH = true;

function resolveWorkspaceRoot(env: CodexBackendEnv): string {
  const explicitRoot = env.CODEX_WORKSPACE_ROOT?.trim();
  if (explicitRoot) return path.resolve(explicitRoot);
  const appServerCwd = env.CODEX_APP_SERVER_CWD?.trim();
  if (appServerCwd) return path.resolve(appServerCwd);
  return process.cwd();
}

function normalizeRelativePath(input: unknown): string {
  if (typeof input !== 'string' || input.trim().length === 0) return '';
  const raw = input.replaceAll('\\', '/').trim();
  const normalized = path.posix.normalize(raw);
  if (normalized === '.' || normalized === '/') return '';
  return normalized.replace(/^\/+/, '');
}

export interface RouteConfigStore {
  workspaceRoot: string;
  getConfig(routePath: string): CodexWorkbenchRouteConfig;
  upsertConfig(routePath: string, values: Partial<CodexWorkbenchRouteConfig>): CodexWorkbenchRouteConfig;
}

type DbStatement = {
  get: (params?: unknown) => unknown;
  run: (params?: unknown) => unknown;
};

type DbConnection = {
  exec: (sql: string) => void;
  prepare: (sql: string) => DbStatement;
};

function createSqliteConnection(dbPath: string): DbConnection {
  const require = createRequire(import.meta.url);
  try {
    const BetterSqlite3 = require('better-sqlite3') as new (filename: string) => DbConnection;
    return new BetterSqlite3(dbPath);
  } catch (betterSqliteError) {
    try {
      const { DatabaseSync } = require('node:sqlite') as { DatabaseSync: new (filename: string) => DbConnection };
      return new DatabaseSync(dbPath);
    } catch (nodeSqliteError) {
      const betterMessage = betterSqliteError instanceof Error ? betterSqliteError.message : String(betterSqliteError);
      const nodeMessage = nodeSqliteError instanceof Error ? nodeSqliteError.message : String(nodeSqliteError);
      throw new Error(
        `No se pudo inicializar SQLite. better-sqlite3: ${betterMessage}. node:sqlite: ${nodeMessage}.`
      );
    }
  }
}

export function createRouteConfigStore(env: CodexBackendEnv): RouteConfigStore {
  const workspaceRoot = resolveWorkspaceRoot(env);
  const dbDir = path.resolve(workspaceRoot, '.codex-workbench');
  fs.mkdirSync(dbDir, { recursive: true });
  const dbPath = path.resolve(dbDir, 'config.db');
  const db = createSqliteConnection(dbPath);

  db.exec(`
    CREATE TABLE IF NOT EXISTS route_configs (
      path TEXT PRIMARY KEY,
      model TEXT NOT NULL DEFAULT '${DEFAULT_MODEL}',
      effort TEXT NOT NULL DEFAULT '${DEFAULT_EFFORT}',
      summary TEXT NOT NULL DEFAULT '${DEFAULT_SUMMARY}',
      include_apply_patch_tool INTEGER NOT NULL DEFAULT 1,
      agents_md TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );
  `);

  const selectStmt = db.prepare(
    `SELECT path, model, effort, summary, include_apply_patch_tool, agents_md, updated_at FROM route_configs WHERE path = ?`
  );
  const upsertStmt = db.prepare(`
    INSERT INTO route_configs(path, model, effort, summary, include_apply_patch_tool, agents_md, updated_at)
    VALUES(@path, @model, @effort, @summary, @include_apply_patch_tool, @agents_md, @updated_at)
    ON CONFLICT(path) DO UPDATE SET
      model=excluded.model,
      effort=excluded.effort,
      summary=excluded.summary,
      include_apply_patch_tool=excluded.include_apply_patch_tool,
      agents_md=excluded.agents_md,
      updated_at=excluded.updated_at
  `);

  const mapRow = (routePath: string, row?: any): CodexWorkbenchRouteConfig => ({
    path: routePath,
    model: row?.model || DEFAULT_MODEL,
    effort: row?.effort || DEFAULT_EFFORT,
    summary: row?.summary || DEFAULT_SUMMARY,
    includeApplyPatchTool: typeof row?.include_apply_patch_tool === 'number' ? row.include_apply_patch_tool === 1 : DEFAULT_APPLY_PATCH,
    agentsMd: typeof row?.agents_md === 'string' ? row.agents_md : '',
    updatedAt: typeof row?.updated_at === 'string' ? row.updated_at : new Date().toISOString()
  });

  const getConfig = (routePath: string): CodexWorkbenchRouteConfig => {
    const normalizedPath = normalizeRelativePath(routePath);
    const row = selectStmt.get(normalizedPath);
    return mapRow(normalizedPath, row);
  };

  const upsertConfig = (routePath: string, values: Partial<CodexWorkbenchRouteConfig>): CodexWorkbenchRouteConfig => {
    const normalizedPath = normalizeRelativePath(routePath);
    const current = getConfig(normalizedPath);
    const next: CodexWorkbenchRouteConfig = {
      ...current,
      ...values,
      path: normalizedPath,
      updatedAt: new Date().toISOString()
    };
    upsertStmt.run({
      path: next.path,
      model: next.model || DEFAULT_MODEL,
      effort: next.effort || DEFAULT_EFFORT,
      summary: next.summary || DEFAULT_SUMMARY,
      include_apply_patch_tool: next.includeApplyPatchTool ? 1 : 0,
      agents_md: next.agentsMd || '',
      updated_at: next.updatedAt
    });
    return next;
  };

  return { workspaceRoot, getConfig, upsertConfig };
}
