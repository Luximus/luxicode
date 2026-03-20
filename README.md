# Codex Workbench NPM Monorepo

This repository is a starter focused on **publishing reusable npm packages** and testing them in a local Astro playground.

## Packages

- `packages/codex-frontend`: Astro UI library and embeddable workbench components.
- `packages/codex-backend`: Node.js + TypeScript agent/server package.
- `packages/codex-shared`: shared event, payload, and config contracts.
- `apps/playground`: Astro app that consumes the libraries from the monorepo.

## Goals

- publish frontend and backend packages to npm
- keep transport contracts shared and typed
- let a host app pass relevant data into the UI library
- keep the layout compact and close to NAVAI-style product shells

## Quick start

```bash
pnpm install
pnpm dev
```

## Publish flow

1. Replace `@luxicode/*` with your real npm scope.
2. Update package metadata.
3. Run checks and build.
4. Publish package by package.

```bash
pnpm check
pnpm build
pnpm check:package-policy
pnpm check:shallow-imports
pnpm publish:shared
pnpm publish:backend
pnpm publish:frontend
```

