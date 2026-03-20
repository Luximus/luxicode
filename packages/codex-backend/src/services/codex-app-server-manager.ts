import { spawn, type ChildProcess } from 'node:child_process';
import type {
  CodexAppServerRuntimeStatus,
  CodexAppServerRuntimeSummary,
  CodexAppServerStatusResponse
} from '@luxicode/codex-shared';
import type { CodexAuthMode } from '@luxicode/codex-shared';
import type { CodexBackendEnv } from '../config/env';

export interface CodexAppServerManager {
  start(): Promise<CodexAppServerStatusResponse>;
  stop(): Promise<CodexAppServerStatusResponse>;
  getStatus(): CodexAppServerStatusResponse;
}

type AuthModeCandidate = Exclude<CodexAuthMode, null>;

interface LaunchAttemptResult {
  ok: boolean;
  mode: AuthModeCandidate;
  errorMessage: string | null;
}

interface SpawnPlan {
  command: string;
  args: string[];
}

const BOOT_GRACE_PERIOD_MS = 200;
const MAX_RECENT_OUTPUT_LINES = 40;

export function createCodexAppServerManager(env: CodexBackendEnv): CodexAppServerManager {
  let child: ChildProcess | null = null;
  let status: CodexAppServerRuntimeStatus = 'stopped';
  let selectedAuthMode: AuthModeCandidate | null = null;
  let lastError: string | null = null;
  let recentOutput: string[] = [];
  let startedAt: string | null = null;
  let lastStartAttemptAt: string | null = null;
  let startAttempts = 0;

  function appendOutput(source: 'stdout' | 'stderr', chunk: string): void {
    const cleaned = chunk.trim();
    if (!cleaned) return;

    const lines = cleaned.split(/\r?\n/).map((line) => `[${source}] ${line}`);
    recentOutput = [...recentOutput, ...lines].slice(-MAX_RECENT_OUTPUT_LINES);
  }

  function getRuntimeSummary(): CodexAppServerRuntimeSummary {
    const commandArgs = buildCommandArgs();
    const fullCommand = [env.CODEX_APP_SERVER_COMMAND, ...commandArgs].join(' ').trim();
    const healthUrl = resolveHealthUrl();

    return {
      status,
      pid: child?.pid ?? null,
      authMode: selectedAuthMode,
      sandboxMode: env.CODEX_SANDBOX_MODE,
      approvalPolicy: env.CODEX_APPROVAL_POLICY,
      lastError,
      command: fullCommand || null,
      healthUrl,
      startedAt,
      lastStartAttemptAt,
      startAttempts
    };
  }

  function toStatusResponse(): CodexAppServerStatusResponse {
    return {
      ok: true,
      appServer: getRuntimeSummary()
    };
  }

  function parseArgs(rawArgs: string): string[] {
    const trimmed = rawArgs.trim();
    if (!trimmed) return [];

    const matches = trimmed.match(/(?:[^\s"]+|"[^"]*")+/g);
    if (!matches) return [];

    return matches.map((token) => token.replace(/^"(.*)"$/, '$1'));
  }

  function buildCommandArgs(): string[] {
    const subcommand = env.CODEX_APP_SERVER_SUBCOMMAND.trim();
    if (!subcommand) {
      return [...parseArgs(env.CODEX_APP_SERVER_ARGS)];
    }

    return [subcommand, ...parseArgs(env.CODEX_APP_SERVER_ARGS)];
  }

  function isWindowsCmdScript(command: string): boolean {
    if (process.platform !== 'win32') return false;
    const normalized = command.trim().toLowerCase();
    return normalized.endsWith('.cmd') || normalized.endsWith('.bat');
  }

  function quoteForCmd(token: string): string {
    if (!/[ \t"]/.test(token)) return token;
    const escaped = token.replace(/"/g, '""');
    return `"${escaped}"`;
  }

  function buildSpawnPlan(command: string, args: string[]): SpawnPlan {
    if (!isWindowsCmdScript(command)) {
      return { command, args };
    }

    const comspec = process.env.ComSpec || 'cmd.exe';
    const commandLine = [command, ...args].map(quoteForCmd).join(' ');

    return {
      command: comspec,
      args: ['/d', '/s', '/c', commandLine]
    };
  }

  function resolveHealthUrl(): string | null {
    const explicit = env.CODEX_APP_SERVER_HEALTH_URL?.trim();
    if (explicit) return explicit;
    return null;
  }

  function getAuthModeOrder(): AuthModeCandidate[] {
    if (env.CODEX_DEFAULT_AUTH_MODE === 'apikey') {
      return env.CODEX_ALLOW_APIKEY_FALLBACK ? ['apikey', 'chatgpt'] : ['apikey'];
    }

    return env.CODEX_ALLOW_APIKEY_FALLBACK ? ['chatgpt', 'apikey'] : ['chatgpt'];
  }

  function buildChildEnv(mode: AuthModeCandidate): NodeJS.ProcessEnv {
    const childEnv: NodeJS.ProcessEnv = {
      ...process.env,
      CODEX_DEFAULT_MODEL: env.CODEX_DEFAULT_MODEL,
      CODEX_NETWORK_ACCESS: String(env.CODEX_NETWORK_ACCESS),
      CODEX_SANDBOX_MODE: env.CODEX_SANDBOX_MODE,
      CODEX_APPROVAL_POLICY: env.CODEX_APPROVAL_POLICY,
      CODEX_AUTH_MODE: mode
    };

    if (mode === 'apikey' && env.OPENAI_API_KEY) {
      childEnv.OPENAI_API_KEY = env.OPENAI_API_KEY;
    }

    return childEnv;
  }

  function attachLifecycleHandlers(activeChild: ChildProcess, mode: AuthModeCandidate): void {
    activeChild.once('spawn', () => {
      selectedAuthMode = mode;
      lastError = null;
      startedAt = new Date().toISOString();
    });

    if (env.CODEX_APP_SERVER_STDIO === 'pipe') {
      activeChild.stdout?.on('data', (chunk: Buffer | string) =>
        appendOutput('stdout', chunk.toString())
      );
      activeChild.stderr?.on('data', (chunk: Buffer | string) =>
        appendOutput('stderr', chunk.toString())
      );
    }

    activeChild.once('error', (error) => {
      status = 'error';
      lastError = error.message;
      if (child === activeChild) {
        child = null;
      }
    });

    activeChild.once('exit', (code, signal) => {
      const stoppedManually = status === 'stopped';
      if (!stoppedManually) {
        if (code === 0 || signal === 'SIGTERM') {
          status = 'stopped';
        } else {
          status = 'error';
          const outputHint = recentOutput.length > 0 ? ` | recent output: ${recentOutput.join(' || ')}` : '';
          lastError = `codex app-server exited (code=${String(code)}, signal=${String(signal)})${outputHint}`;
        }
      }

      if (child === activeChild) {
        child = null;
      }
    });
  }

  async function waitForHealthIfConfigured(activeChild: ChildProcess): Promise<string | null> {
    const healthUrl = resolveHealthUrl();
    if (!healthUrl) {
      await new Promise((resolve) => setTimeout(resolve, BOOT_GRACE_PERIOD_MS));
      if (activeChild.exitCode !== null) {
        return `exited during startup grace period (exitCode=${String(activeChild.exitCode)})`;
      }
      return null;
    }

    const deadline = Date.now() + env.CODEX_APP_SERVER_HEALTH_TIMEOUT_MS;
    let lastProbeError = '';

    while (Date.now() < deadline) {
      if (activeChild.exitCode !== null) {
        return `exited before health probe succeeded (exitCode=${String(activeChild.exitCode)})`;
      }

      try {
        const response = await fetch(healthUrl, {
          method: 'GET',
          signal: AbortSignal.timeout(Math.max(500, env.CODEX_APP_SERVER_HEALTH_INTERVAL_MS))
        });

        if (response.ok) {
          return null;
        }

        lastProbeError = `health responded ${response.status}`;
      } catch (error) {
        lastProbeError = error instanceof Error ? error.message : String(error);
      }

      await new Promise((resolve) => setTimeout(resolve, env.CODEX_APP_SERVER_HEALTH_INTERVAL_MS));
    }

    return `health check timeout for ${healthUrl}${lastProbeError ? ` (${lastProbeError})` : ''}`;
  }

  async function launchWithMode(mode: AuthModeCandidate): Promise<LaunchAttemptResult> {
    if (mode === 'apikey' && !env.OPENAI_API_KEY) {
      return {
        ok: false,
        mode,
        errorMessage: 'OPENAI_API_KEY is required for apikey mode'
      };
    }

    status = 'starting';
    selectedAuthMode = mode;
    recentOutput = [];

    const spawnPlan = buildSpawnPlan(env.CODEX_APP_SERVER_COMMAND, buildCommandArgs());
    const spawnedChild = spawn(spawnPlan.command, spawnPlan.args, {
      cwd: env.CODEX_APP_SERVER_CWD || process.cwd(),
      env: buildChildEnv(mode),
      stdio: env.CODEX_APP_SERVER_STDIO
    });

    child = spawnedChild;
    attachLifecycleHandlers(spawnedChild, mode);

    await new Promise((resolve, reject) => {
      spawnedChild.once('spawn', resolve);
      spawnedChild.once('error', reject);
      spawnedChild.once('exit', (code, signal) =>
        reject(new Error(`exited during startup (code=${String(code)}, signal=${String(signal)})`))
      );
    }).catch((error: Error) => {
      throw error;
    });

    const healthError = await waitForHealthIfConfigured(spawnedChild);

    if (healthError) {
      try {
        spawnedChild.kill('SIGTERM');
      } catch {
        // no-op
      }

      const outputHint = recentOutput.length > 0 ? ` | recent output: ${recentOutput.join(' || ')}` : '';
      return {
        ok: false,
        mode,
        errorMessage: `${healthError}${outputHint}`
      };
    }

    if (spawnedChild.exitCode !== null) {
      return {
        ok: false,
        mode,
        errorMessage: `exited after startup checks (exitCode=${String(spawnedChild.exitCode)})`
      };
    }

    status = 'running';
    return {
      ok: true,
      mode,
      errorMessage: null
    };
  }

  async function start(): Promise<CodexAppServerStatusResponse> {
    if (child && status === 'running') {
      return toStatusResponse();
    }

    lastError = null;
    lastStartAttemptAt = new Date().toISOString();
    startAttempts += 1;
    const modes = getAuthModeOrder();
    const failures: string[] = [];

    for (const mode of modes) {
      try {
        const result = await launchWithMode(mode);
        if (result.ok) {
          return toStatusResponse();
        }

        failures.push(`${mode}: ${result.errorMessage ?? 'unknown error'}`);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        failures.push(`${mode}: ${message}`);
      }
    }

    status = 'error';
    selectedAuthMode = null;
    lastError = `failed to start codex app-server (${failures.join(' | ')})`;
    return toStatusResponse();
  }

  async function stop(): Promise<CodexAppServerStatusResponse> {
    if (!child) {
      status = 'stopped';
      startedAt = null;
      return toStatusResponse();
    }

    const activeChild = child;
    status = 'stopped';

    await new Promise<void>((resolve) => {
      let done = false;

      const finalize = () => {
        if (done) return;
        done = true;
        resolve();
      };

      activeChild.once('exit', () => finalize());

      try {
        activeChild.kill('SIGTERM');
      } catch {
        finalize();
      }

      setTimeout(() => {
        if (done) return;
        try {
          activeChild.kill('SIGKILL');
        } catch {
          // no-op
        }
        finalize();
      }, 1200);
    });

    child = null;
    startedAt = null;
    return toStatusResponse();
  }

  return {
    start,
    stop,
    getStatus: toStatusResponse
  };
}

