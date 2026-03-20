import type { CodexWorkbenchStatusResponse } from '@luxicode/codex-shared';
import type { CodexWorkbenchState } from './workbench-state';

export async function getWorkbenchStatus(
  state: CodexWorkbenchState
): Promise<CodexWorkbenchStatusResponse> {
  return await state.getStatus();
}

