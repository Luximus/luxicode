# Versioning Policy

This repository uses Semantic Versioning (`MAJOR.MINOR.PATCH`) for publishable packages:

- `@luxicode/codex-shared`
- `@luxicode/codex-backend`
- `@luxicode/codex-frontend`

## Rules

1. Bump `PATCH` for bug fixes and non-breaking internal improvements.
2. Bump `MINOR` for backward-compatible API additions.
3. Bump `MAJOR` for breaking API changes.
4. Keep publishable package versions aligned in this monorepo release flow.
5. Update `CHANGELOG.md` in every release.

## Scope policy

1. Publishable packages must share the same npm scope (default `@luxicode`).
2. Scope and version policy is enforced by `pnpm check:package-policy`.

## Release checklist

1. `pnpm check`
2. `pnpm build`
3. `pnpm check:package-policy`
4. `pnpm check:shallow-imports`
5. `pnpm validate:publish`
6. `pnpm smoke:packages`
7. Review tarballs in `.artifacts/`
8. Publish in dependency order:
   1. `pnpm publish:shared`
   2. `pnpm publish:backend`
   3. `pnpm publish:frontend`

