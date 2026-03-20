# AGENTS.md

## Product intent
Build a reusable Codex workbench as npm packages:
- `@luxicode/codex-frontend`
- `@luxicode/codex-backend`
- `@luxicode/codex-shared`

## Rules
1. Keep frontend embeddable and framework-light for Astro consumers.
2. Keep backend package publishable as a Node ESM package.
3. Put shared request/response/event types in `packages/codex-shared`.
4. Prefer clear public APIs over deep internal imports.
5. Maintain bilingual docs when editing package READMEs.
6. Do not hardcode secrets.
7. Preserve the playground as the main integration test surface.

## Package boundaries
- frontend: components, UI props, theme tokens, UI helpers
- backend: local agent server, routes, config, orchestration stubs
- shared: contracts, DTOs, events, defaults

## Coding style
- TypeScript strict mode
- ESM only
- small files and explicit exports
- keep examples real and copy-pasteable

