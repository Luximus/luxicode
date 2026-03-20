import { z } from 'zod';

const sandboxModeSchema = z.enum(['read-only', 'workspace-write', 'danger-full-access']);
const approvalPolicySchema = z.enum(['never', 'on-request', 'on-failure', 'untrusted']);

const envSchema = z.object({
  CODEX_AGENT_PORT: z.coerce.number().default(4872),
  CODEX_AGENT_HOST: z.string().default('127.0.0.1'),
  CODEX_DEFAULT_MODEL: z.string().default('gpt-5.4'),
  CODEX_DEFAULT_AUTH_MODE: z.enum(['chatgpt', 'apikey']).default('chatgpt'),
  CODEX_ALLOW_APIKEY_FALLBACK: z.coerce.boolean().default(true),
  CODEX_NETWORK_ACCESS: z.coerce.boolean().default(false),
  CODEX_APP_SERVER_COMMAND: z.string().default('codex'),
  CODEX_APP_SERVER_SUBCOMMAND: z.string().default('app-server'),
  CODEX_APP_SERVER_ARGS: z.string().default(''),
  CODEX_APP_SERVER_CWD: z.string().optional(),
  CODEX_APP_SERVER_STDIO: z.enum(['pipe', 'inherit']).default('pipe'),
  CODEX_APP_SERVER_AUTOSTART: z.coerce.boolean().default(false),
  CODEX_APP_SERVER_STARTUP_TIMEOUT_MS: z.coerce.number().default(1500),
  CODEX_APP_SERVER_BASE_URL: z.string().optional(),
  CODEX_APP_SERVER_WORKBENCH_STATUS_PATH: z.string().default('/api/workbench/status'),
  CODEX_APP_SERVER_WORKBENCH_SESSIONS_PATH: z.string().default('/api/workbench/sessions'),
  CODEX_APP_SERVER_WORKBENCH_CHAT_PATH: z.string().default('/api/workbench/chat'),
  CODEX_APP_SERVER_AUTH_STATUS_PATH: z.string().default('/api/workbench/auth/status'),
  CODEX_APP_SERVER_AUTH_CHATGPT_START_PATH: z.string().default('/api/workbench/auth/chatgpt/start'),
  CODEX_APP_SERVER_AUTH_APIKEY_PATH: z.string().default('/api/workbench/auth/apikey'),
  CODEX_APP_SERVER_FETCH_TIMEOUT_MS: z.coerce.number().default(1200),
  CODEX_APP_SERVER_EVENTS_URL: z.string().optional(),
  CODEX_APP_SERVER_EVENTS_PATH: z.string().default('/api/workbench/events'),
  CODEX_APP_SERVER_EVENTS_CONNECT_TIMEOUT_MS: z.coerce.number().default(1500),
  CODEX_APP_SERVER_HEALTH_URL: z.string().optional(),
  CODEX_APP_SERVER_HEALTH_TIMEOUT_MS: z.coerce.number().default(5000),
  CODEX_APP_SERVER_HEALTH_INTERVAL_MS: z.coerce.number().default(250),
  CODEX_CORS_ORIGIN: z.string().default('http://localhost:4321'),
  CODEX_WORKSPACE_ROOT: z.string().optional(),
  CODEX_CONSOLE_TIMEOUT_MS: z.coerce.number().default(15000),
  CODEX_CONSOLE_MAX_OUTPUT_CHARS: z.coerce.number().default(20000),
  CODEX_LOGS_DIR: z.string().optional(),
  CODEX_LOGS_MAX_ENTRIES_PER_DAY: z.coerce.number().default(500),
  CODEX_SANDBOX_MODE: sandboxModeSchema.default('workspace-write'),
  CODEX_APPROVAL_POLICY: approvalPolicySchema.default('never'),
  OPENAI_API_KEY: z.string().optional()
});

export type CodexBackendEnv = z.infer<typeof envSchema>;

export function readCodexBackendEnv(source: NodeJS.ProcessEnv = process.env): CodexBackendEnv {
  return envSchema.parse(source);
}
