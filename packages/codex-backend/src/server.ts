import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { startCodexAgentServer } from './index';

function loadEnvFiles(): void {
  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '../../.env'),
    path.resolve(process.cwd(), '../../../.env')
  ];

  for (const file of candidates) {
    if (fs.existsSync(file)) {
      dotenv.config({ path: file, override: false });
    }
  }
}

loadEnvFiles();

startCodexAgentServer().catch((error) => {
  console.error('[codex-backend] failed to start', error);
  process.exit(1);
});
