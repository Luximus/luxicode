import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  CodexWorkbenchLogEntry,
  CodexWorkbenchLogLevel
} from '@luxicode/codex-shared';
import type { CodexBackendEnv } from '../config/env';

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function toDay(timestamp: Date): string {
  return timestamp.toISOString().slice(0, 10);
}

function resolveLogsDir(env: CodexBackendEnv): string {
  const configured = env.CODEX_LOGS_DIR?.trim();
  if (configured) return path.resolve(configured);
  return path.resolve(process.cwd(), '.artifacts', 'codex-logs');
}

function buildLogFilePath(logsDir: string, day: string): string {
  return path.join(logsDir, `${day}.log`);
}

function parseLogLine(line: string): CodexWorkbenchLogEntry | null {
  try {
    const parsed = JSON.parse(line) as CodexWorkbenchLogEntry;
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.id !== 'string') return null;
    if (typeof parsed.timestamp !== 'string') return null;
    if (typeof parsed.day !== 'string') return null;
    if (typeof parsed.scope !== 'string') return null;
    if (typeof parsed.level !== 'string') return null;
    if (typeof parsed.message !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

function createLogId(): string {
  return `log_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

function normalizeDay(input: string | null | undefined): string {
  const value = typeof input === 'string' ? input.trim() : '';
  if (!value) return toDay(new Date());
  if (!DAY_PATTERN.test(value)) return toDay(new Date());
  return value;
}

export interface CodexLogStore {
  append(input: {
    level?: CodexWorkbenchLogLevel;
    scope: CodexWorkbenchLogEntry['scope'];
    message: string;
    meta?: Record<string, unknown>;
  }): Promise<CodexWorkbenchLogEntry>;
  listDates(): Promise<string[]>;
  readDay(day?: string): Promise<CodexWorkbenchLogEntry[]>;
  clear(day?: string): Promise<string[]>;
}

export function createCodexLogStore(env: CodexBackendEnv): CodexLogStore {
  const logsDir = resolveLogsDir(env);

  async function ensureDir(): Promise<void> {
    await fs.mkdir(logsDir, { recursive: true });
  }

  async function append(input: {
    level?: CodexWorkbenchLogLevel;
    scope: CodexWorkbenchLogEntry['scope'];
    message: string;
    meta?: Record<string, unknown>;
  }): Promise<CodexWorkbenchLogEntry> {
    await ensureDir();
    const now = new Date();
    const day = toDay(now);
    const entry: CodexWorkbenchLogEntry = {
      id: createLogId(),
      timestamp: now.toISOString(),
      day,
      scope: input.scope,
      level: input.level ?? 'info',
      message: input.message,
      ...(input.meta ? { meta: input.meta } : {})
    };
    const filePath = buildLogFilePath(logsDir, day);
    await fs.appendFile(filePath, `${JSON.stringify(entry)}\n`, 'utf8');
    return entry;
  }

  async function listDates(): Promise<string[]> {
    await ensureDir();
    const files = await fs.readdir(logsDir, { withFileTypes: true });
    const days = files
      .filter((entry) => entry.isFile() && entry.name.endsWith('.log'))
      .map((entry) => entry.name.slice(0, -4))
      .filter((day) => DAY_PATTERN.test(day))
      .sort((a, b) => (a < b ? 1 : -1));
    return days;
  }

  async function readDay(dayInput?: string): Promise<CodexWorkbenchLogEntry[]> {
    await ensureDir();
    const day = normalizeDay(dayInput);
    const filePath = buildLogFilePath(logsDir, day);
    let raw = '';
    try {
      raw = await fs.readFile(filePath, 'utf8');
    } catch {
      return [];
    }
    const entries = raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map(parseLogLine)
      .filter((entry): entry is CodexWorkbenchLogEntry => Boolean(entry))
      .sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));

    const maxEntries = Math.max(50, env.CODEX_LOGS_MAX_ENTRIES_PER_DAY);
    return entries.slice(0, maxEntries);
  }

  async function clear(dayInput?: string): Promise<string[]> {
    await ensureDir();
    const day = typeof dayInput === 'string' ? dayInput.trim() : '';
    if (day) {
      if (!DAY_PATTERN.test(day)) return [];
      const filePath = buildLogFilePath(logsDir, day);
      try {
        await fs.unlink(filePath);
        return [day];
      } catch {
        return [];
      }
    }

    const dates = await listDates();
    await Promise.all(
      dates.map(async (date) => {
        const filePath = buildLogFilePath(logsDir, date);
        await fs.unlink(filePath).catch(() => undefined);
      })
    );
    return dates;
  }

  return {
    append,
    listDates,
    readDay,
    clear
  };
}

