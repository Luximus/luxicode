import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const rootDir = resolve(process.cwd());
const expectedScope = (process.env.WORKBENCH_SCOPE ?? '@luxicode').trim();

const packages = [
  { name: 'shared', path: join(rootDir, 'packages/codex-shared/package.json') },
  { name: 'backend', path: join(rootDir, 'packages/codex-backend/package.json') },
  { name: 'frontend', path: join(rootDir, 'packages/codex-frontend/package.json') }
];

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[package-policy] ${message}`);
  }
}

const parsedPackages = packages.map((item) => ({
  ...item,
  json: readJson(item.path)
}));

for (const pkg of parsedPackages) {
  const packageName = pkg.json.name;
  assert(
    typeof packageName === 'string' && packageName.startsWith(`${expectedScope}/`),
    `${pkg.name} name must start with scope ${expectedScope}: found ${String(packageName)}`
  );

  assert(typeof pkg.json.description === 'string' && pkg.json.description.length > 0, `${pkg.name} must have description`);
  assert(Array.isArray(pkg.json.keywords) && pkg.json.keywords.length > 0, `${pkg.name} must have keywords`);
  assert(typeof pkg.json.license === 'string' && pkg.json.license.length > 0, `${pkg.name} must have license`);
  assert(typeof pkg.json.homepage === 'string' && pkg.json.homepage.length > 0, `${pkg.name} must have homepage`);
  assert(typeof pkg.json.repository?.url === 'string', `${pkg.name} must have repository.url`);
  assert(typeof pkg.json.bugs?.url === 'string', `${pkg.name} must have bugs.url`);
  assert(pkg.json.publishConfig?.access === 'public', `${pkg.name} publishConfig.access must be public`);
  assert(typeof pkg.json.engines?.node === 'string' && pkg.json.engines.node.length > 0, `${pkg.name} must declare engines.node`);
  assert(pkg.json.type === 'module', `${pkg.name} must be ESM type module`);
}

const versions = parsedPackages.map((pkg) => String(pkg.json.version ?? ''));
const uniqueVersions = new Set(versions);
assert(uniqueVersions.size === 1, `publishable packages must share one version. Found: ${versions.join(', ')}`);

console.log(
  `[package-policy] ok scope=${expectedScope} version=${versions[0]} packages=${parsedPackages
    .map((pkg) => pkg.json.name)
    .join(', ')}`
);

