# ROADMAP - NPM-first Codex Workbench

Updated: 2026-03-19

Legend:
- `[x]` Completed
- `[~]` In progress
- `[ ]` Pending

## Objective
Turn the project into a publishable package system instead of a single app.

Main deliverables:
- `@luxicode/codex-frontend`
- `@luxicode/codex-backend`
- `@luxicode/codex-shared`
- `apps/playground` to test the packages as a consumer app

---

## Phase 1 - Package foundation
- [x] Create workspace-ready monorepo
- [x] Define public package names, exports, files, and publish config
- [x] Move shared contracts into `codex-shared`
- [x] Keep README in English and Spanish for main packages

## Phase 2 - Shared contracts
- [x] Auth mode types
- [x] Workbench config types
- [x] Workspace selection payloads
- [x] Transport events for agent, auth, thread, diffs, and errors
- [x] Shared mock payloads for the playground

## Phase 3 - Frontend npm package
- [x] Export Astro components from the package entrypoint
- [x] Export CSS tokens and utilities
- [x] Expose typed props to pass relevant data from the host app
- [x] Support compact and full-shell modes
- [x] Document import examples for Astro apps

## Phase 4 - Backend npm package
- [x] Export a Fastify-based local agent server factory
- [x] Export env helpers and route registration
- [x] Export backend client/server contracts
- [x] Add a minimal mock implementation first, then Codex app-server integration later (mock+state+SSE+session mutation + app-server status/events/auth bridges + runtime policy route + auth state sync/events)

## Phase 5 - Playground app
- [x] Consume frontend package through workspace import
- [x] Consume backend route contract types
- [x] Pass real typed props into the workbench component
- [x] Provide a visual validation surface for npm package changes (status + SSE + session mutation + app-server control panel + live workbench hydration)

## Phase 6 - Codex integration
- [x] Add `codex app-server` process wrapper (backend manager + start/stop/status + health probe/runtime diagnostics + manager tests + status/events/auth bridges + runtime policy visibility)
- [x] Add ChatGPT login default strategy (runtime/local auth route orchestration + playground controls + auth mode sync events)
- [x] Add API key fallback orchestration (auth mode fallback order in manager + auth API key route/bridge + playground validation controls)
- [x] Add workspace sandbox policy and approvals (strict env enums + runtime policy endpoint + manager runtime policy exposure)

## Phase 7 - Publishing hardening
- [x] Finalize package metadata (keywords/repository/bugs/homepage/engines + scope/version policy checks automated)
- [x] Changelog and versioning policy
- [x] npm publish validation
- [x] Smoke tests in a clean project

## Package API principles
- [x] Shallow imports only (automated `check:shallow-imports` policy)
- [x] Every package must have a stable `exports` map
- [x] Examples must work by copy/paste
- [x] Host apps should pass config via props or factories, never through hidden globals

