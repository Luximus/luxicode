# @luxicode/codex-frontend

Componentes Astro embebibles para Codex Workbench.

## Objetivo

Este paquete estÃ¡ preparado para publicarse en npm e importarse desde cualquier proyecto Astro como capa de interfaz reutilizable.

## InstalaciÃ³n

```bash
pnpm add @luxicode/codex-frontend @luxicode/codex-shared
```

## API pÃºblica

- `CodexWorkbench`
- `CodexPanelShell`
- `CodexChatScreen`
- `CodexLauncherButton`
- `StatusBadge`
- tipos compartidos reexportados desde `@luxicode/codex-shared`

## Ejemplo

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

## CLI de arranque rapido

Este paquete incluye un CLI para crear una pagina Astro en el proyecto donde ejecutes el comando.

```bash
npx @luxicode/codex-frontend init
```

Opciones:

- `--page <ruta>`: ruta de la pagina Astro a crear (por defecto auto-detecta)
- `--agent-url <url>`: fallback para `PUBLIC_CODEX_AGENT_URL`
- `--force`: sobrescribe el archivo si ya existe

Plantillas para servidor Debian:

```bash
npx @luxicode/codex-frontend debian-nginx --domain panel.midominio.com
npx @luxicode/codex-frontend debian-apache --domain panel.midominio.com
```

Ambos comandos generan archivos de virtual host y muestran comandos para configurar HTTP/HTTPS con Certbot.

## Actualizaciones en vivo

`CodexWorkbench` soporta hidrataciÃƒÂ³n opcional por SSE para actualizar estado/sesiones:

- `enableLiveUpdates?: boolean` para habilitar actualizaciones con EventSource en el navegador
- `liveEventsUrl?: string` para sobrescribir la URL por defecto (`config.agentBaseUrl + /api/workbench/events`)

## Modos de layout

`CodexWorkbench` soporta dos layouts usando `config.compact`:

- `compact: true` usa una vista compacta con paneles resumidos
- `compact: false` (por defecto) usa full-shell con paneles de sesiones, hilo activo y diffs pendientes

## Nota de publicaciÃ³n

Los paquetes Astro pueden publicarse directamente con archivos fuente soportados, incluyendo `.astro`, `.ts` y `.css`. Manten el entrypoint corto y estable.

