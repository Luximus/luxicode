import {
  CODEX_WORKBENCH_RUNTIME_POLICY_PATH,
  type CodexRuntimePolicyResponse
} from '@luxicode/codex-shared';
import type { FastifyInstance } from 'fastify';
import type { CodexBackendEnv } from '../config/env';

export async function registerRuntimePolicyRoute(
  app: FastifyInstance,
  env: CodexBackendEnv
): Promise<void> {
  app.get(CODEX_WORKBENCH_RUNTIME_POLICY_PATH, async (): Promise<CodexRuntimePolicyResponse> => {
    return {
      ok: true,
      policy: {
        sandboxMode: env.CODEX_SANDBOX_MODE,
        approvalPolicy: env.CODEX_APPROVAL_POLICY,
        enforcedBy: 'env'
      }
    };
  });
}

