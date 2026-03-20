# Changelog

All notable changes to this project will be documented in this file.

The format is inspired by Keep a Changelog and this project follows SemVer.

## [Unreleased]

### Added
- Backend in-memory workbench state with SSE events and session mutation routes.
- Backend `codex app-server` manager with `status/start/stop` routes.
- Playground controls for session mutation, SSE diagnostics, and app-server lifecycle.
- Frontend `CodexWorkbench` live updates via optional SSE hydration.
- Publish validation and smoke test scripts:
  - `pnpm validate:publish`
  - `pnpm smoke:packages`

### Changed
- Shared contracts expanded with app-server and session DTOs.
- Roadmap tracking now includes completed/in-progress checkboxes.
