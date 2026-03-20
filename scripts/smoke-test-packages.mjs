import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

const rootDir = resolve(process.cwd());
const artifactsDir = join(rootDir, '.artifacts');

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? rootDir,
    stdio: 'inherit',
    shell: process.platform === 'win32'
  });

  if (result.status !== 0) {
    throw new Error(`Command failed: ${command} ${args.join(' ')}`);
  }
}

function readVersion(relativePath) {
  const raw = readFileSync(join(rootDir, relativePath), 'utf8');
  return JSON.parse(raw).version;
}

const versions = {
  shared: readVersion('packages/codex-shared/package.json'),
  backend: readVersion('packages/codex-backend/package.json'),
  frontend: readVersion('packages/codex-frontend/package.json')
};

const tarballs = {
  shared: join(artifactsDir, `your-scope-codex-shared-${versions.shared}.tgz`),
  backend: join(artifactsDir, `your-scope-codex-backend-${versions.backend}.tgz`),
  frontend: join(artifactsDir, `your-scope-codex-frontend-${versions.frontend}.tgz`)
};

run('node', ['scripts/validate-publish.mjs']);

const smokeDir = mkdtempSync(join(tmpdir(), 'codex-workbench-smoke-'));

try {
  const packageJson = {
    name: 'codex-workbench-smoke',
    private: true,
    type: 'module',
    scripts: {
      check: 'astro check'
    },
    dependencies: {
      '@luxicode/codex-backend': `file:${tarballs.backend}`,
      '@luxicode/codex-frontend': `file:${tarballs.frontend}`,
      '@luxicode/codex-shared': `file:${tarballs.shared}`,
      astro: '^5.12.2'
    },
    devDependencies: {
      '@astrojs/check': '^0.9.8',
      typescript: '^5.9.2'
    },
    pnpm: {
      overrides: {
        '@luxicode/codex-shared': `file:${tarballs.shared}`
      }
    }
  };

  writeFileSync(join(smokeDir, 'package.json'), JSON.stringify(packageJson, null, 2));
  writeFileSync(
    join(smokeDir, 'astro.config.mjs'),
    `import { defineConfig } from 'astro/config';\n\nexport default defineConfig({ site: 'http://localhost:4321' });\n`
  );
  writeFileSync(
    join(smokeDir, 'tsconfig.json'),
    `{
  "extends": "astro/tsconfigs/strict"
}
`
  );

  mkdirSync(join(smokeDir, 'src/pages'), { recursive: true });

  writeFileSync(
    join(smokeDir, 'src/pages/index.astro'),
    `---
import { CodexWorkbench } from '@luxicode/codex-frontend';
import { mockWorkbenchData, type CodexWorkbenchConfig } from '@luxicode/codex-shared';

const config: CodexWorkbenchConfig = {
  agentBaseUrl: 'http://127.0.0.1:4872',
  defaultAuthMode: 'chatgpt',
  allowApiKeyFallback: true,
  defaultLanguage: 'en'
};
---

<CodexWorkbench config={config} data={mockWorkbenchData} />
`
  );

  run('pnpm', ['install'], { cwd: smokeDir });
  run('pnpm', ['check'], { cwd: smokeDir });
  writeFileSync(
    join(smokeDir, 'smoke-import.mjs'),
    `import { createCodexAgentServer } from '@luxicode/codex-backend';
import { mockWorkbenchData } from '@luxicode/codex-shared';

if (!mockWorkbenchData || typeof createCodexAgentServer !== 'function') {
  throw new Error('Smoke import failed');
}

console.log('Smoke import ok');
`
  );
  run('node', ['smoke-import.mjs'], { cwd: smokeDir });

  console.log(`[smoke-test] completed in ${smokeDir}`);
} finally {
  rmSync(smokeDir, { recursive: true, force: true });
}

