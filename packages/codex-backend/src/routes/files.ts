import { promises as fs, type Dirent } from 'node:fs';
import path from 'node:path';
import {
  CODEX_WORKBENCH_FILES_ACTION_PATH,
  CODEX_WORKBENCH_FILE_PATH,
  CODEX_WORKBENCH_FILES_PATH,
  CODEX_WORKBENCH_FILE_RAW_PATH,
  type CodexFileActionRequest,
  type CodexFileActionResponse,
  type CodexFileContentResponse,
  type CodexFileEntry,
  type CodexFileExplorerResponse,
  type CodexFileViewKind
} from '@luxicode/codex-shared';
import type { FastifyInstance } from 'fastify';
import type { CodexBackendEnv } from '../config/env';

const MAX_ENTRIES = 600;
const MAX_TEXT_BYTES = 300_000;
const TEXT_LIKE_FILENAMES = new Set([
  '.gitignore',
  '.npmignore',
  '.editorconfig',
  '.gitattributes',
  '.prettierrc',
  '.prettierignore',
  '.eslintrc',
  '.eslintignore',
  'dockerfile',
  'makefile',
  'license',
  'readme'
]);

const mimeByExtension: Record<string, string> = {
  txt: 'text/plain; charset=utf-8',
  md: 'text/markdown; charset=utf-8',
  json: 'application/json; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  jsx: 'text/javascript; charset=utf-8',
  ts: 'text/typescript; charset=utf-8',
  tsx: 'text/typescript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  html: 'text/html; charset=utf-8',
  xml: 'application/xml; charset=utf-8',
  yml: 'application/x-yaml; charset=utf-8',
  yaml: 'application/x-yaml; charset=utf-8',
  sh: 'text/x-shellscript; charset=utf-8',
  env: 'text/plain; charset=utf-8',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  bmp: 'image/bmp',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  pdf: 'application/pdf'
};

function resolveWorkspaceRoot(env: CodexBackendEnv): string {
  const explicitRoot = env.CODEX_WORKSPACE_ROOT?.trim();
  if (explicitRoot) return path.resolve(explicitRoot);

  const appServerCwd = env.CODEX_APP_SERVER_CWD?.trim();
  if (appServerCwd) return path.resolve(appServerCwd);

  return process.cwd();
}

function normalizeRelativePath(input: unknown): string {
  if (typeof input !== 'string' || input.trim().length === 0) return '';
  const raw = input.replaceAll('\\', '/').trim();
  const normalized = path.posix.normalize(raw);
  if (normalized === '.' || normalized === '/') return '';
  return normalized.replace(/^\/+/, '');
}

function ensureInsideRoot(root: string, target: string): void {
  const rel = path.relative(root, target);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error('Path is outside workspace root');
  }
}

function resolveTargetPath(root: string, input: unknown): { absolute: string; relative: string } {
  const relative = normalizeRelativePath(input);
  const absolute = path.resolve(root, relative || '.');
  ensureInsideRoot(root, absolute);
  return { absolute, relative };
}

function extensionForName(name: string): string | null {
  const ext = path.extname(name).replace(/^\./, '').toLowerCase();
  return ext || null;
}

function mimeForExtension(extension: string | null): string {
  if (!extension) return 'application/octet-stream';
  return mimeByExtension[extension] ?? 'application/octet-stream';
}

function isTextLikeFilename(name: string): boolean {
  return TEXT_LIKE_FILENAMES.has(name.toLowerCase());
}

function isLikelyTextBuffer(buffer: Buffer): boolean {
  if (buffer.byteLength === 0) return true;
  const sample = buffer.subarray(0, Math.min(buffer.byteLength, 4096));
  let suspicious = 0;
  for (let index = 0; index < sample.length; index += 1) {
    const byte = sample[index] ?? 0;
    if (byte === 0) return false;
    const isControl = byte < 7 || (byte > 13 && byte < 32);
    if (isControl) suspicious += 1;
  }
  return suspicious / sample.length < 0.03;
}

function kindForMime(mime: string): CodexFileViewKind {
  if (mime.startsWith('text/') || mime.includes('json') || mime.includes('xml') || mime.includes('yaml')) {
    return 'text';
  }
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime.startsWith('video/')) return 'video';
  return 'binary';
}

function toEntry(relativeParent: string, dirent: Dirent): CodexFileEntry {
  const relPath = relativeParent ? `${relativeParent}/${dirent.name}` : dirent.name;
  const extension = dirent.isFile() ? extensionForName(dirent.name) : null;
  return {
    name: dirent.name,
    relativePath: relPath,
    type: dirent.isDirectory() ? 'directory' : 'file',
    extension,
    hidden: dirent.name.startsWith('.'),
    hasChildren: dirent.isDirectory()
  };
}

export async function registerFilesRoute(app: FastifyInstance, env: CodexBackendEnv): Promise<void> {
  app.get(CODEX_WORKBENCH_FILES_PATH, async (request, reply) => {
    const workspaceRoot = resolveWorkspaceRoot(env);
    const requestedPath = normalizeRelativePath((request.query as { path?: string } | undefined)?.path);
    const targetPath = path.resolve(workspaceRoot, requestedPath || '.');

    try {
      ensureInsideRoot(workspaceRoot, targetPath);

      const stats = await fs.stat(targetPath);
      if (!stats.isDirectory()) {
        return reply.status(400).send({ ok: false, error: 'Target path must be a directory' });
      }

      const dirents = await fs.readdir(targetPath, { withFileTypes: true });
      const entries = dirents
        .map((dirent) => toEntry(requestedPath, dirent))
        .sort((a, b) => {
          if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
          return a.name.localeCompare(b.name);
        })
        .slice(0, MAX_ENTRIES);

      const payload: CodexFileExplorerResponse = {
        ok: true,
        root: workspaceRoot,
        requestedPath,
        entries
      };

      return reply.send(payload);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to read path';
      return reply.status(400).send({ ok: false, error: message });
    }
  });

  app.get(CODEX_WORKBENCH_FILE_PATH, async (request, reply) => {
    const workspaceRoot = resolveWorkspaceRoot(env);
    const relativePath = normalizeRelativePath((request.query as { path?: string } | undefined)?.path);
    if (!relativePath) {
      return reply.status(400).send({ ok: false, error: 'Query path is required' });
    }

    const targetPath = path.resolve(workspaceRoot, relativePath);
    try {
      ensureInsideRoot(workspaceRoot, targetPath);
      const stats = await fs.stat(targetPath);
      if (!stats.isFile()) {
        return reply.status(400).send({ ok: false, error: 'Target path must be a file' });
      }

      const fileName = path.basename(targetPath);
      const extension = extensionForName(fileName);
      const initialMime = mimeForExtension(extension);
      const initialKind = kindForMime(initialMime);
      const fullBuffer = await fs.readFile(targetPath);

      const shouldTreatAsText =
        initialKind === 'text' || isTextLikeFilename(fileName) || isLikelyTextBuffer(fullBuffer);
      const mime = shouldTreatAsText ? 'text/plain; charset=utf-8' : initialMime;
      const kind = shouldTreatAsText ? 'text' : initialKind;
      const base: CodexFileContentResponse = {
        ok: true,
        root: workspaceRoot,
        relativePath,
        kind,
        mime,
        size: stats.size,
        updatedAt: stats.mtime.toISOString()
      };

      if (kind === 'text') {
        const truncated = fullBuffer.byteLength > MAX_TEXT_BYTES;
        const content = fullBuffer.subarray(0, MAX_TEXT_BYTES).toString('utf8');
        return reply.send({
          ...base,
          content,
          truncated,
          rawUrl: `${CODEX_WORKBENCH_FILE_RAW_PATH}?path=${encodeURIComponent(relativePath)}`
        } satisfies CodexFileContentResponse);
      }

      return reply.send({
        ...base,
        rawUrl: `${CODEX_WORKBENCH_FILE_RAW_PATH}?path=${encodeURIComponent(relativePath)}`
      } satisfies CodexFileContentResponse);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to read file';
      return reply.status(400).send({ ok: false, error: message });
    }
  });

  app.get(CODEX_WORKBENCH_FILE_RAW_PATH, async (request, reply) => {
    const workspaceRoot = resolveWorkspaceRoot(env);
    const relativePath = normalizeRelativePath((request.query as { path?: string } | undefined)?.path);
    if (!relativePath) {
      return reply.status(400).send({ ok: false, error: 'Query path is required' });
    }

    const targetPath = path.resolve(workspaceRoot, relativePath);
    try {
      ensureInsideRoot(workspaceRoot, targetPath);
      const stats = await fs.stat(targetPath);
      if (!stats.isFile()) {
        return reply.status(400).send({ ok: false, error: 'Target path must be a file' });
      }

      const extension = extensionForName(path.basename(targetPath));
      const mime = mimeForExtension(extension);
      const buffer = await fs.readFile(targetPath);
      reply.header('Content-Type', mime);
      reply.header('Cache-Control', 'no-store');
      return reply.send(buffer);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to stream file';
      return reply.status(400).send({ ok: false, error: message });
    }
  });

  app.post(CODEX_WORKBENCH_FILES_ACTION_PATH, async (request, reply) => {
    const workspaceRoot = resolveWorkspaceRoot(env);
    const body = (request.body ?? {}) as Partial<CodexFileActionRequest>;
    const action = typeof body.action === 'string' ? body.action : '';
    const hasTargetPath = typeof body.targetPath === 'string';
    const targetPathInput = hasTargetPath ? String(body.targetPath) : '';
    if (!action || !hasTargetPath) {
      return reply.status(400).send({ ok: false, error: 'action and targetPath are required' });
    }

    try {
      const target = resolveTargetPath(workspaceRoot, targetPathInput);

      if (action === 'rename-file' || action === 'rename-directory') {
        const targetStats = await fs.stat(target.absolute);
        if (action === 'rename-file' && !targetStats.isFile()) {
          return reply.status(400).send({ ok: false, error: 'Target path must be a file' });
        }
        if (action === 'rename-directory' && !targetStats.isDirectory()) {
          return reply.status(400).send({ ok: false, error: 'Target path must be a directory' });
        }
        const destinationPath = typeof body.destinationPath === 'string' ? body.destinationPath : '';
        if (!destinationPath) return reply.status(400).send({ ok: false, error: 'destinationPath is required' });
        const destination = resolveTargetPath(workspaceRoot, destinationPath);
        await fs.rename(target.absolute, destination.absolute);
        const payload: CodexFileActionResponse = {
          ok: true,
          action,
          targetPath: target.relative,
          resultingPath: destination.relative
        };
        return payload;
      }

      if (action === 'delete-file' || action === 'delete-directory') {
        const targetStats = await fs.stat(target.absolute);
        if (action === 'delete-file' && !targetStats.isFile()) {
          return reply.status(400).send({ ok: false, error: 'Target path must be a file' });
        }
        if (action === 'delete-directory' && !targetStats.isDirectory()) {
          return reply.status(400).send({ ok: false, error: 'Target path must be a directory' });
        }
        await fs.rm(target.absolute, { recursive: action === 'delete-directory', force: true });
        const payload: CodexFileActionResponse = {
          ok: true,
          action,
          targetPath: target.relative
        };
        return payload;
      }

      if (action === 'create-file') {
        const fileName = typeof body.name === 'string' ? body.name.trim() : '';
        if (!fileName) return reply.status(400).send({ ok: false, error: 'name is required' });
        const baseDir = target.absolute;
        const targetStats = await fs.stat(baseDir);
        if (!targetStats.isDirectory()) {
          return reply.status(400).send({ ok: false, error: 'Target path must be a directory' });
        }
        const newFile = path.resolve(baseDir, fileName);
        ensureInsideRoot(workspaceRoot, newFile);
        const newFileRelative = normalizeRelativePath(path.relative(workspaceRoot, newFile));
        const content = typeof body.content === 'string' ? body.content : '';
        await fs.writeFile(newFile, content, { encoding: 'utf8', flag: 'wx' });
        const payload: CodexFileActionResponse = {
          ok: true,
          action,
          targetPath: target.relative,
          resultingPath: newFileRelative
        };
        return payload;
      }

      if (action === 'move-entry') {
        const destinationPath = typeof body.destinationPath === 'string' ? body.destinationPath : '';
        if (!destinationPath) return reply.status(400).send({ ok: false, error: 'destinationPath is required' });
        const destination = resolveTargetPath(workspaceRoot, destinationPath);
        const destinationStats = await fs.stat(destination.absolute);
        if (!destinationStats.isDirectory()) {
          return reply.status(400).send({ ok: false, error: 'destinationPath must be a directory' });
        }

        const targetStats = await fs.stat(target.absolute);
        if (!targetStats.isFile() && !targetStats.isDirectory()) {
          return reply.status(400).send({ ok: false, error: 'targetPath must be a file or directory' });
        }

        const nextAbsolute = path.resolve(destination.absolute, path.basename(target.absolute));
        ensureInsideRoot(workspaceRoot, nextAbsolute);
        if (targetStats.isDirectory()) {
          const rel = path.relative(target.absolute, nextAbsolute);
          if (!rel.startsWith('..') && !path.isAbsolute(rel)) {
            return reply.status(400).send({ ok: false, error: 'Cannot move a directory inside itself' });
          }
        }
        await fs.rename(target.absolute, nextAbsolute);
        const resultingPath = normalizeRelativePath(path.relative(workspaceRoot, nextAbsolute));
        const payload: CodexFileActionResponse = {
          ok: true,
          action,
          targetPath: target.relative,
          resultingPath
        };
        return payload;
      }

      return reply.status(400).send({ ok: false, error: `Unsupported action: ${action}` });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to execute file action';
      return reply.status(400).send({ ok: false, error: message });
    }
  });
}
