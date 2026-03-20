# @luxicode/codex-frontend

Embeddable Astro components for the Codex Workbench.

## Why this package exists

This package is designed to be published to npm and imported into any Astro project as a reusable UI layer.

## Install

```bash
pnpm add @luxicode/codex-frontend @luxicode/codex-shared
```

## Public API

- `CodexWorkbench`
- `CodexPanelShell`
- `CodexChatScreen`
- `CodexLauncherButton`
- `StatusBadge`
- shared typed props re-exported from `@luxicode/codex-shared`

## Example

```astro
---
import { CodexWorkbench } from '@luxicode/codex-frontend';
import { mockWorkbenchData, type CodexWorkbenchConfig } from '@luxicode/codex-shared';

const config: CodexWorkbenchConfig = {
  agentBaseUrl: 'http://127.0.0.1:4872',
  defaultAuthMode: 'chatgpt',
  allowApiKeyFallback: true,
  defaultLanguage: 'es'
};
---

<CodexWorkbench config={config} data={mockWorkbenchData} enableLiveUpdates />
```

## Quick bootstrap CLI

This package includes a CLI to scaffold an Astro page in the project where you run the command.

```bash
npx @luxicode/codex-frontend init
```

Options:

- `--page <path>`: target Astro page path (default auto-detect)
- `--agent-url <url>`: fallback for `PUBLIC_CODEX_AGENT_URL`
- `--force`: overwrite existing page

Debian server config templates:

```bash
npx @luxicode/codex-frontend debian-nginx --domain panel.example.com
npx @luxicode/codex-frontend debian-apache --domain panel.example.com
```

Both commands generate ready-to-copy vhost files and print setup commands for HTTP/HTTPS with Certbot.

## Live updates

`CodexWorkbench` supports optional SSE hydration for status/session updates:

- `enableLiveUpdates?: boolean` to enable browser-side EventSource updates
- `liveEventsUrl?: string` to override the default events URL (`config.agentBaseUrl + /api/workbench/events`)

## Layout modes

`CodexWorkbench` supports two shell layouts via `config.compact`:

- `compact: true` uses a condensed shell with summarized panels
- `compact: false` (default) uses full-shell mode with sessions, active thread, and pending diffs panels

## Publish notes

Astro packages can publish supported source files directly, including `.astro`, `.ts`, and `.css`. Keep the package entrypoint shallow and stable.

