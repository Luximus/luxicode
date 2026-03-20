# @luxicode/codex-backend

Node.js + TypeScript backend package for the local Codex workbench agent.

## Why this package exists

This package is meant to be published to npm and reused by host applications that need a local Node agent or a packaged backend entrypoint.

## Install

```bash
pnpm add @luxicode/codex-backend @luxicode/codex-shared
```

## Public API

- `createCodexAgentServer()`
- `startCodexAgentServer()`
- `readCodexBackendEnv()`
- shared HTTP response contracts

## Example

```ts
import { startCodexAgentServer } from '@luxicode/codex-backend';

await startCodexAgentServer();
```

## Environment variables

- `CODEX_AGENT_PORT`
- `CODEX_AGENT_HOST`
- `CODEX_DEFAULT_MODEL`
- `CODEX_DEFAULT_AUTH_MODE`
- `CODEX_ALLOW_APIKEY_FALLBACK`
- `CODEX_NETWORK_ACCESS`
- `CODEX_APP_SERVER_COMMAND`
- `CODEX_APP_SERVER_SUBCOMMAND`
- `CODEX_APP_SERVER_ARGS`
- `CODEX_APP_SERVER_CWD`
- `CODEX_APP_SERVER_STDIO`
- `CODEX_APP_SERVER_AUTOSTART`
- `CODEX_APP_SERVER_STARTUP_TIMEOUT_MS`
- `CODEX_APP_SERVER_BASE_URL`
- `CODEX_APP_SERVER_WORKBENCH_STATUS_PATH`
- `CODEX_APP_SERVER_WORKBENCH_SESSIONS_PATH`
- `CODEX_APP_SERVER_WORKBENCH_CHAT_PATH`
- `CODEX_APP_SERVER_AUTH_STATUS_PATH`
- `CODEX_APP_SERVER_AUTH_CHATGPT_START_PATH`
- `CODEX_APP_SERVER_AUTH_APIKEY_PATH`
- `CODEX_APP_SERVER_FETCH_TIMEOUT_MS`
- `CODEX_APP_SERVER_EVENTS_URL`
- `CODEX_APP_SERVER_EVENTS_PATH`
- `CODEX_APP_SERVER_EVENTS_CONNECT_TIMEOUT_MS`
- `CODEX_APP_SERVER_HEALTH_URL`
- `CODEX_APP_SERVER_HEALTH_TIMEOUT_MS`
- `CODEX_APP_SERVER_HEALTH_INTERVAL_MS`
- `CODEX_CORS_ORIGIN`
- `CODEX_WORKSPACE_ROOT`
- `CODEX_CONSOLE_TIMEOUT_MS`
- `CODEX_CONSOLE_MAX_OUTPUT_CHARS`
- `CODEX_SANDBOX_MODE`
- `CODEX_APPROVAL_POLICY`
- `OPENAI_API_KEY`

## Architecture note

Use this package as the local agent/backend surface, and keep the UI package independent so host apps can pass relevant state into the frontend components.

