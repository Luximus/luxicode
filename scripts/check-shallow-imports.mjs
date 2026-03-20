import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const rootDir = resolve(process.cwd());
const expectedScope = (process.env.WORKBENCH_SCOPE ?? '@luxicode').trim();
const sourceDirs = [join(rootDir, 'apps'), join(rootDir, 'packages'), join(rootDir, 'scripts')];

const ignoredDirectoryNames = new Set(['node_modules', 'dist', '.artifacts', '.git']);
const allowedSubpaths = new Set([`${expectedScope}/codex-frontend/styles.css`]);
const fileExtensions = new Set(['.ts', '.tsx', '.js', '.mjs', '.cjs', '.astro', '.md']);

function listFiles(dir, files = []) {
  const entries = readdirSync(dir);
  for (const entry of entries) {
    const absolutePath = join(dir, entry);
    const rel = relative(rootDir, absolutePath);
    const stats = statSync(absolutePath);

    if (stats.isDirectory()) {
      if (ignoredDirectoryNames.has(entry)) continue;
      listFiles(absolutePath, files);
      continue;
    }

    const extension = [...fileExtensions].find((ext) => entry.endsWith(ext));
    if (!extension) continue;
    files.push({ absolutePath, rel });
  }
  return files;
}

const deepImportPattern = new RegExp(`${expectedScope.replace('/', '\\/')}/codex-(frontend|backend|shared)/[^'\"\\s)]+`, 'g');
const violations = [];

for (const dir of sourceDirs) {
  for (const file of listFiles(dir)) {
    const content = readFileSync(file.absolutePath, 'utf8');
    const matches = content.match(deepImportPattern) ?? [];
    for (const match of matches) {
      if (allowedSubpaths.has(match)) continue;
      violations.push(`${file.rel}: ${match}`);
    }
  }
}

if (violations.length > 0) {
  throw new Error(`[shallow-imports] deep imports detected\n${violations.join('\n')}`);
}

console.log('[shallow-imports] ok');

