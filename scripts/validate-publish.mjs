import { existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const rootDir = resolve(process.cwd());
const artifactsDir = join(rootDir, '.artifacts');

const packages = [
  {
    name: '@luxicode/codex-shared',
    expectedPrefix: 'your-scope-codex-shared-',
    packageJsonPath: join(rootDir, 'packages/codex-shared/package.json'),
    cwd: join(rootDir, 'packages/codex-shared')
  },
  {
    name: '@luxicode/codex-backend',
    expectedPrefix: 'your-scope-codex-backend-',
    packageJsonPath: join(rootDir, 'packages/codex-backend/package.json'),
    cwd: join(rootDir, 'packages/codex-backend')
  },
  {
    name: '@luxicode/codex-frontend',
    expectedPrefix: 'your-scope-codex-frontend-',
    packageJsonPath: join(rootDir, 'packages/codex-frontend/package.json'),
    cwd: join(rootDir, 'packages/codex-frontend')
  }
];

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? rootDir,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

  if (result.status !== 0) {
    throw new Error(`Command failed: ${command} ${args.join(' ')}`);
  }
}

function readVersion(packageJsonPath) {
  const raw = readFileSync(packageJsonPath, 'utf8');
  const parsed = JSON.parse(raw);
  return parsed.version;
}

function assertTarballExists(prefix, version) {
  const tarballPath = join(artifactsDir, `${prefix}${version}.tgz`);
  if (!existsSync(tarballPath)) {
    throw new Error(`Missing tarball: ${tarballPath}`);
  }

  const size = statSync(tarballPath).size;
  if (size <= 0) {
    throw new Error(`Empty tarball: ${tarballPath}`);
  }
}

if (existsSync(artifactsDir)) {
  rmSync(artifactsDir, { recursive: true, force: true });
}

mkdirSync(artifactsDir, { recursive: true });

for (const pkg of packages) {
  const version = readVersion(pkg.packageJsonPath);
  run('pnpm', ['build'], { cwd: pkg.cwd });
  run('pnpm', ['pack', '--pack-destination', artifactsDir], { cwd: pkg.cwd });
  assertTarballExists(pkg.expectedPrefix, version);
}

console.log(`[publish-validate] tarballs generated in ${artifactsDir}`);

