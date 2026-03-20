# @luxicode/codex-backend

Paquete backend en Node.js + TypeScript para el agente local de Codex Workbench.

## Objetivo

Este paquete estÃ¡ pensado para publicarse en npm y reutilizarse desde aplicaciones host que necesiten un agente local Node o un entrypoint backend empaquetado.

## InstalaciÃ³n

```bash
pnpm add @luxicode/codex-backend @luxicode/codex-shared
```

## API pÃºblica

- `createCodexAgentServer()`
- `startCodexAgentServer()`
- `readCodexBackendEnv()`
- contratos HTTP compartidos

## Ejemplo

```ts
import { startCodexAgentServer } from '@luxicode/codex-backend';

await startCodexAgentServer();
```

## Variables de entorno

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

## Nota de arquitectura

Usa este paquete como superficie del agente/backend local, y mantÃ©n el paquete UI independiente para que la app host pueda pasar estado relevante a los componentes frontend.

