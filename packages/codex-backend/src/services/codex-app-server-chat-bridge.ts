import { spawn } from 'node:child_process';
import path from 'node:path';
import type {
  CodexChatMessage,
  CodexChatRequest,
  CodexChatResponse
} from '@luxicode/codex-shared';
import type { CodexBackendEnv } from '../config/env';

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function resolveUrl(env: CodexBackendEnv, path: string): string | null {
  const explicitBaseUrl = env.CODEX_APP_SERVER_BASE_URL?.trim();
  if (explicitBaseUrl) {
    return new URL(path, `${explicitBaseUrl}/`).toString();
  }

  const healthUrl = env.CODEX_APP_SERVER_HEALTH_URL?.trim();
  if (!healthUrl) return null;

  try {
    const parsed = new URL(healthUrl);
    const base = `${parsed.protocol}//${parsed.host}`;
    return new URL(path, `${base}/`).toString();
  } catch {
    return null;
  }
}

function normalizeMessage(value: unknown): CodexChatMessage | null {
  const node = asRecord(value);
  if (!node) return null;
  const id = node.id;
  const role = node.role;
  const content = node.content;
  const createdAt = node.createdAt ?? node.created_at;

  if (typeof id !== 'string' || typeof content !== 'string' || typeof createdAt !== 'string') return null;
  if (role !== 'user' && role !== 'assistant' && role !== 'system') return null;

  return {
    id,
    role,
    content,
    createdAt
  };
}

export interface CodexAppServerChatBridge {
  sendPrompt(payload: CodexChatRequest): Promise<CodexChatResponse | null>;
}

interface SpawnPlan {
  command: string;
  args: string[];
}

interface PendingResponse {
  resolve: (value: Record<string, unknown>) => void;
  reject: (reason?: unknown) => void;
}

interface ChatExecutionResult {
  threadId: string;
  message: CodexChatMessage;
}

function parseArgs(rawArgs: string): string[] {
  const trimmed = rawArgs.trim();
  if (!trimmed) return [];

  const matches = trimmed.match(/(?:[^\s"]+|"[^"]*")+/g);
  if (!matches) return [];

  return matches.map((token) => token.replace(/^"(.*)"$/, '$1'));
}

function buildCommandArgs(env: CodexBackendEnv): string[] {
  const parsedArgs = parseArgs(env.CODEX_APP_SERVER_ARGS);
  const subcommand = env.CODEX_APP_SERVER_SUBCOMMAND.trim();
  if (!subcommand) return parsedArgs;
  return [subcommand, ...parsedArgs];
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

function buildChildEnv(env: CodexBackendEnv): NodeJS.ProcessEnv {
  const selectedMode =
    env.CODEX_DEFAULT_AUTH_MODE === 'apikey' || !env.CODEX_ALLOW_APIKEY_FALLBACK
      ? env.CODEX_DEFAULT_AUTH_MODE
      : 'chatgpt';

  const childEnv: NodeJS.ProcessEnv = {
    ...process.env,
    CODEX_DEFAULT_MODEL: env.CODEX_DEFAULT_MODEL,
    CODEX_NETWORK_ACCESS: String(env.CODEX_NETWORK_ACCESS),
    CODEX_SANDBOX_MODE: env.CODEX_SANDBOX_MODE,
    CODEX_APPROVAL_POLICY: env.CODEX_APPROVAL_POLICY,
    CODEX_AUTH_MODE: selectedMode
  };

  if (env.OPENAI_API_KEY) {
    childEnv.OPENAI_API_KEY = env.OPENAI_API_KEY;
  }

  return childEnv;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(message)), timeoutMs);
    promise
      .then((value) => {
        clearTimeout(timeout);
        resolve(value);
      })
      .catch((error) => {
        clearTimeout(timeout);
        reject(error);
      });
  });
}

function normalizeId(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'string' && value.length > 0) return value;
  return null;
}

function asString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function asRecordOrNull(value: unknown): Record<string, unknown> | null {
  return asRecord(value);
}

function makeInitializeParams() {
  return {
    clientInfo: {
      name: 'orion-workbench',
      title: 'Orion Workbench',
      version: '0.2.0'
    }
  };
}

function shouldApprove(policy: CodexBackendEnv['CODEX_APPROVAL_POLICY']): boolean {
  return policy === 'never';
}

function buildLegacyApprovalResult(policy: CodexBackendEnv['CODEX_APPROVAL_POLICY']) {
  return {
    decision: shouldApprove(policy) ? 'approved' : 'denied'
  };
}

function buildV2ApprovalResult(policy: CodexBackendEnv['CODEX_APPROVAL_POLICY']) {
  return {
    decision: shouldApprove(policy) ? 'accept' : 'decline'
  };
}

function resolveEffort(
  value: CodexChatRequest['effort']
): 'low' | 'medium' | 'high' | null {
  if (value === 'low' || value === 'medium' || value === 'high') return value;
  return null;
}

function resolveSummary(
  value: CodexChatRequest['summary']
): 'auto' | 'verbose' | 'none' {
  if (value === 'verbose' || value === 'none' || value === 'auto') return value;
  return 'auto';
}

function resolveWorkingDirectory(env: CodexBackendEnv, requestedCwd: string | undefined): string {
  const workspaceRoot = env.CODEX_WORKSPACE_ROOT?.trim()
    ? path.resolve(env.CODEX_WORKSPACE_ROOT.trim())
    : env.CODEX_APP_SERVER_CWD?.trim()
      ? path.resolve(env.CODEX_APP_SERVER_CWD.trim())
      : process.cwd();

  if (!requestedCwd || requestedCwd.trim().length === 0) {
    return workspaceRoot;
  }

  const requested = requestedCwd.replaceAll('\\', '/').trim();
  const relative = requested === '/' ? '' : requested.replace(/^\/+/, '');
  const resolved = path.resolve(workspaceRoot, relative || '.');
  const rel = path.relative(workspaceRoot, resolved);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return workspaceRoot;
  return resolved;
}

async function executeViaStdio(
  env: CodexBackendEnv,
  payload: CodexChatRequest
): Promise<ChatExecutionResult | null> {
  const requestedModel =
    typeof payload.model === 'string' && payload.model.trim().length > 0
      ? payload.model.trim()
      : env.CODEX_DEFAULT_MODEL;
  const requestedEffort = resolveEffort(payload.effort);
  const requestedSummary = resolveSummary(payload.summary);
  const requestedCwd = resolveWorkingDirectory(env, payload.cwd);
  const contextPaths = Array.isArray(payload.contextPaths)
    ? payload.contextPaths.filter((entry) => typeof entry === 'string' && entry.trim().length > 0).slice(0, 40)
    : [];
  const contextPrefix =
    contextPaths.length > 0
      ? `Contexto de rutas relevantes del usuario:\n${contextPaths.map((entry) => `- ${entry}`).join('\n')}\n\n`
      : '';
  const promptText = `${contextPrefix}${payload.prompt}`;
  const includeApplyPatchTool =
    typeof payload.includeApplyPatchTool === 'boolean' ? payload.includeApplyPatchTool : null;

  const spawnPlan = buildSpawnPlan(env.CODEX_APP_SERVER_COMMAND, buildCommandArgs(env));
  const child = spawn(spawnPlan.command, spawnPlan.args, {
    cwd: requestedCwd,
    env: buildChildEnv(env),
    stdio: ['pipe', 'pipe', env.CODEX_APP_SERVER_STDIO]
  });

  if (!child.stdin || !child.stdout) {
    try {
      child.kill('SIGTERM');
    } catch {
      // no-op
    }
    return null;
  }
  const childStdin = child.stdin;
  const childStdout = child.stdout;

  const pending = new Map<string, PendingResponse>();
  let lastAssistantText = '';
  let lastAssistantId = `msg_runtime_${Date.now()}`;
  let conversationId = payload.threadId ?? '';
  let outputBuffer = '';
  let settleCompletion: ((value: CodexChatMessage | null) => void) | null = null;
  let settled = false;

  function finishCompletion(value: CodexChatMessage | null): void {
    if (settled) return;
    settled = true;
    settleCompletion?.(value);
  }

  function handleNotification(notification: Record<string, unknown>): void {
    const method = asString(notification.method);
    const params = asRecordOrNull(notification.params);
    if (!method || !params) return;

    if (method === 'item/completed') {
      const item = asRecordOrNull(params.item);
      if (item?.type === 'agentMessage') {
        const itemId = asString(item.id);
        const text = asString(item.text);
        if (itemId) lastAssistantId = itemId;
        if (text) lastAssistantText = text;
      }
    }

    if (method === 'codex/event/agent_message') {
      const msg = asRecordOrNull(params.msg);
      const message = asString(msg?.message);
      if (message) lastAssistantText = message;
    }

    if (method === 'codex/event/task_complete') {
      const msg = asRecordOrNull(params.msg);
      const lastAgentMessage = asString(msg?.last_agent_message);
      if (lastAgentMessage) {
        lastAssistantText = lastAgentMessage;
      }

      const now = new Date().toISOString();
      finishCompletion({
        id: lastAssistantId,
        role: 'assistant',
        content: lastAssistantText || 'Sin respuesta del runtime.',
        createdAt: now
      });
    }

    if (method === 'codex/event/error' || method === 'error') {
      const msg = asRecordOrNull(params.msg);
      const errorNode = asRecordOrNull(params.error);
      const message =
        asString(msg?.message) ??
        asString(errorNode?.message) ??
        'Error desconocido del runtime.';
      lastAssistantText = `Error del runtime: ${message}`;
    }
  }

  function writeMessage(message: Record<string, unknown>): void {
    childStdin.write(`${JSON.stringify(message)}\n`);
  }

  function request(
    id: number,
    method: string,
    params: Record<string, unknown> | null
  ): Promise<Record<string, unknown>> {
    return new Promise((resolve, reject) => {
      pending.set(String(id), { resolve, reject });
      writeMessage({
        method,
        id,
        params
      });
    });
  }

  function notification(method: string): void {
    writeMessage({ method });
  }

  function parseLine(line: string): void {
    if (!line.trim()) return;
    let parsed: Record<string, unknown> | null = null;

    try {
      parsed = JSON.parse(line) as Record<string, unknown>;
    } catch {
      return;
    }

    const id = normalizeId(parsed.id);
    if (id) {
      const waiter = pending.get(id);
      if (waiter) {
        pending.delete(id);
        const errorNode = asRecordOrNull(parsed.error);
        if (errorNode) {
          const message = asString(errorNode.message) ?? 'Unknown JSON-RPC error';
          waiter.reject(new Error(message));
          return;
        }
        const result = asRecordOrNull(parsed.result) ?? {};
        waiter.resolve(result);
        return;
      }

      const method = asString(parsed.method);
      if (method === 'applyPatchApproval' || method === 'execCommandApproval') {
        writeMessage({
          id: parsed.id,
          result: buildLegacyApprovalResult(env.CODEX_APPROVAL_POLICY)
        });
        return;
      }

      if (
        method === 'item/fileChange/requestApproval' ||
        method === 'item/commandExecution/requestApproval'
      ) {
        writeMessage({
          id: parsed.id,
          result: buildV2ApprovalResult(env.CODEX_APPROVAL_POLICY)
        });
        return;
      }

      return;
    }

    handleNotification(parsed);
  }

  childStdout.on('data', (chunk: Buffer | string) => {
    outputBuffer += chunk.toString();
    const lines = outputBuffer.split(/\r?\n/);
    outputBuffer = lines.pop() ?? '';
    for (const line of lines) {
      parseLine(line);
    }
  });

  child.once('error', () => {
    finishCompletion(null);
  });

  child.once('exit', () => {
    if (!settled) {
      const now = new Date().toISOString();
      finishCompletion({
        id: lastAssistantId,
        role: 'assistant',
        content: lastAssistantText || 'Sin respuesta del runtime.',
        createdAt: now
      });
    }
  });

  try {
    await withTimeout(
      new Promise<void>((resolve, reject) => {
        child.once('spawn', () => resolve());
        child.once('error', reject);
      }),
      Math.max(3000, env.CODEX_APP_SERVER_STARTUP_TIMEOUT_MS),
      'app-server startup timeout'
    );

    await withTimeout(
      request(1, 'initialize', makeInitializeParams()),
      5000,
      'initialize timeout'
    );
    notification('initialized');

    if (payload.threadId) {
      try {
        await withTimeout(
          request(2, 'resumeConversation', {
            path: null,
            conversationId: payload.threadId,
            history: null,
            overrides: null
          }),
          5000,
          'resume conversation timeout'
        );
        conversationId = payload.threadId;
      } catch {
        conversationId = '';
      }
    }

    if (!conversationId) {
      const created = await withTimeout(
        request(2, 'newConversation', {
          model: requestedModel,
          modelProvider: null,
          profile: null,
          cwd: requestedCwd,
          approvalPolicy: env.CODEX_APPROVAL_POLICY,
          sandbox: env.CODEX_SANDBOX_MODE,
          config: null,
          baseInstructions: null,
          developerInstructions: null,
          compactPrompt: null,
          includeApplyPatchTool
        }),
        7000,
        'new conversation timeout'
      );

      const createdConversationId = asString(created.conversationId);
      if (!createdConversationId) return null;
      conversationId = createdConversationId;
    }

    await withTimeout(
      request(3, 'addConversationListener', {
        conversationId,
        experimentalRawEvents: true
      }),
      5000,
      'listener setup timeout'
    );

    await withTimeout(
      request(4, 'sendUserTurn', {
        conversationId,
        items: [{ type: 'text', data: { text: promptText } }],
        cwd: requestedCwd,
        approvalPolicy: env.CODEX_APPROVAL_POLICY,
        sandboxPolicy:
          env.CODEX_SANDBOX_MODE === 'danger-full-access'
            ? { type: 'danger-full-access' }
            : env.CODEX_SANDBOX_MODE === 'read-only'
              ? { type: 'read-only' }
              : {
                  type: 'workspace-write',
                  network_access: env.CODEX_NETWORK_ACCESS,
                  exclude_tmpdir_env_var: false,
                  exclude_slash_tmp: false
                },
        model: requestedModel,
        effort: requestedEffort,
        summary: requestedSummary
      }),
      7000,
      'turn start timeout'
    );

    const completion = await withTimeout(
      new Promise<CodexChatMessage | null>((resolve) => {
        settleCompletion = resolve;
      }),
      Math.max(45000, env.CODEX_APP_SERVER_FETCH_TIMEOUT_MS),
      'turn completion timeout'
    );

    if (!completion) return null;
    return {
      threadId: conversationId,
      message: completion
    };
  } catch {
    return null;
  } finally {
    for (const waiter of pending.values()) {
      waiter.reject(new Error('app-server stream closed'));
    }
    pending.clear();

    try {
      childStdin.end();
    } catch {
      // no-op
    }
    if (!child.killed) {
      try {
        child.kill('SIGTERM');
      } catch {
        // no-op
      }
    }
  }
}

export function createCodexAppServerChatBridge(env: CodexBackendEnv): CodexAppServerChatBridge {
  const chatUrl = resolveUrl(env, env.CODEX_APP_SERVER_WORKBENCH_CHAT_PATH);

  async function sendPrompt(payload: CodexChatRequest): Promise<CodexChatResponse | null> {
    if (chatUrl) {
      try {
        const response = await fetch(chatUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(env.CODEX_APP_SERVER_FETCH_TIMEOUT_MS)
        });
        if (response.ok) {
          const node = asRecord(await response.json());
          if (node) {
            const threadId = node.threadId ?? node.thread_id;
            const message = normalizeMessage(node.message);
            if (typeof threadId === 'string' && message) {
              return {
                ok: true,
                threadId,
                message,
                provider: 'runtime'
              };
            }
          }
        }
      } catch {
        // fallback to stdio runtime bridge
      }
    }

    const runtimeViaStdio = await executeViaStdio(env, payload);
    if (!runtimeViaStdio) {
      return null;
    }

    return {
      ok: true,
      threadId: runtimeViaStdio.threadId,
      message: runtimeViaStdio.message,
      provider: 'runtime'
    };
  }

  return {
    sendPrompt
  };
}

