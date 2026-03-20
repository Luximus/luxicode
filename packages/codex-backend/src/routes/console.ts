import { spawn } from 'node:child_process';
import path from 'node:path';
import {
  CODEX_WORKBENCH_CONSOLE_EXEC_PATH,
  CODEX_WORKBENCH_CONSOLE_HISTORY_PATH,
  type CodexConsoleEntry,
  type CodexConsoleExecRequest,
  type CodexConsoleExecResponse,
  type CodexConsoleHistoryResponse
} from '@luxicode/codex-shared';
import type { FastifyInstance } from 'fastify';
import type { CodexBackendEnv } from '../config/env';
import type { CodexLogStore } from '../services/codex-logs-store';

const MAX_HISTORY = 120;
const history: CodexConsoleEntry[] = [];
type RuntimeShellMode = NonNullable<CodexConsoleExecRequest['shell']>;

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

function resolveCwd(root: string, requested: unknown): string {
  const relative = normalizeRelativePath(requested);
  const target = path.resolve(root, relative || '.');
  const rel = path.relative(root, target);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return root;
  return target;
}

function trimToMax(value: string, maxChars: number): string {
  if (value.length <= maxChars) return value;
  return `${value.slice(0, maxChars)}\n...[truncated ${value.length - maxChars} chars]`;
}

async function runCommand(
  command: string,
  cwd: string,
  shellMode: RuntimeShellMode,
  timeoutMs: number,
  maxChars: number
): Promise<Omit<CodexConsoleEntry, 'id' | 'command' | 'cwd' | 'startedAt' | 'finishedAt'>> {
  return await new Promise((resolve) => {
    const onWindows = process.platform === 'win32';
    const normalizedMode: RuntimeShellMode =
      shellMode === 'auto' ? (onWindows ? 'windows' : 'linux') : shellMode;
    const linuxLike = normalizedMode === 'linux' || normalizedMode === 'ubuntu' || normalizedMode === 'debian';

    const spawnArgs = (() => {
      if (!linuxLike) {
        if (onWindows) {
          return {
            shell: true as const,
            command,
            args: [] as string[]
          };
        }
        return {
          shell: false as const,
          command: 'bash',
          args: ['-lc', command]
        };
      }

      if (onWindows) {
        const distro =
          normalizedMode === 'ubuntu' ? 'Ubuntu' : normalizedMode === 'debian' ? 'Debian' : '';
        return {
          shell: false as const,
          command: 'wsl.exe',
          args: distro ? ['-d', distro, '--', 'bash', '-lc', command] : ['bash', '-lc', command]
        };
      }

      return {
        shell: false as const,
        command: 'bash',
        args: ['-lc', command]
      };
    })();

    const child = spawn(spawnArgs.command, spawnArgs.args, {
      cwd,
      shell: spawnArgs.shell,
      windowsHide: true,
      env: process.env
    });

    let stdout = '';
    let stderr = '';
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
    }, timeoutMs);

    child.stdout.on('data', (chunk: Buffer | string) => {
      stdout += String(chunk);
      if (stdout.length > maxChars) {
        stdout = stdout.slice(0, maxChars);
      }
    });

    child.stderr.on('data', (chunk: Buffer | string) => {
      stderr += String(chunk);
      if (stderr.length > maxChars) {
        stderr = stderr.slice(0, maxChars);
      }
    });

    child.on('error', (error) => {
      clearTimeout(timer);
      resolve({
        exitCode: -1,
        timedOut: false,
        stdout: trimToMax(stdout, maxChars),
        stderr: trimToMax(`${stderr}\n${String(error)}`.trim(), maxChars)
      });
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({
        exitCode: typeof code === 'number' ? code : null,
        timedOut,
        stdout: trimToMax(stdout, maxChars),
        stderr: trimToMax(stderr, maxChars)
      });
    });
  });
}

export async function registerConsoleRoutes(
  app: FastifyInstance,
  env: CodexBackendEnv,
  logStore?: CodexLogStore
): Promise<void> {
  app.get(CODEX_WORKBENCH_CONSOLE_HISTORY_PATH, async () => {
    const payload: CodexConsoleHistoryResponse = {
      ok: true,
      entries: history
    };
    return payload;
  });

  app.post(CODEX_WORKBENCH_CONSOLE_EXEC_PATH, async (request, reply) => {
    const body = (request.body ?? {}) as Partial<CodexConsoleExecRequest>;
    const command = typeof body.command === 'string' ? body.command.trim() : '';
    const onWindows = process.platform === 'win32';
    const requestedShell = typeof body.shell === 'string' ? body.shell : 'auto';
    const shellMode: RuntimeShellMode =
      requestedShell === 'windows' ||
      requestedShell === 'linux' ||
      requestedShell === 'ubuntu' ||
      requestedShell === 'debian' ||
      requestedShell === 'auto'
        ? requestedShell
        : onWindows
          ? 'windows'
          : 'linux';
    if (!command) {
      return reply.status(400).send({ ok: false, error: 'command is required' });
    }

    const workspaceRoot = resolveWorkspaceRoot(env);
    const cwd = resolveCwd(workspaceRoot, body.cwd);
    const startedAt = new Date().toISOString();
    await logStore?.append({
      scope: 'console',
      level: 'info',
      message: 'console.command.started',
      meta: {
        command,
        cwd,
        shell: shellMode
      }
    });
    const result = await runCommand(
      command,
      cwd,
      shellMode,
      env.CODEX_CONSOLE_TIMEOUT_MS,
      env.CODEX_CONSOLE_MAX_OUTPUT_CHARS
    );
    const finishedAt = new Date().toISOString();

    const entry: CodexConsoleEntry = {
      id: `cmd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      command,
      cwd,
      startedAt,
      finishedAt,
      exitCode: result.exitCode,
      timedOut: result.timedOut,
      stdout: result.stdout,
      stderr: result.stderr
    };

    history.unshift(entry);
    if (history.length > MAX_HISTORY) {
      history.length = MAX_HISTORY;
    }

    const payload: CodexConsoleExecResponse = {
      ok: true,
      entry
    };

    await logStore?.append({
      scope: 'console',
      level: entry.exitCode === 0 ? 'info' : 'warn',
      message: 'console.command.finished',
      meta: {
        command: entry.command,
        cwd: entry.cwd,
        exitCode: entry.exitCode,
        timedOut: entry.timedOut,
        stdoutChars: entry.stdout.length,
        stderrChars: entry.stderr.length
      }
    });
    return payload;
  });
}
