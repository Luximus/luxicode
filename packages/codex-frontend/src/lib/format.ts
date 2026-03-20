import type { CodexAuthMode } from '@luxicode/codex-shared';

export function formatAuthMode(mode: CodexAuthMode): string {
  if (!mode) return 'Not connected';
  if (mode === 'chatgpt') return 'ChatGPT';
  if (mode === 'apikey') return 'API key';
  return 'ChatGPT external tokens';
}

