import {
  mockDiffs,
  mockThread,
  mockWorkbenchData,
  type CodexAgentEvent,
  type CodexAuthMode,
  type CodexDiffSummary,
  type CodexRateLimitState,
  type CodexSessionSummary,
  type CodexThreadMessage,
  type CodexThreadSummary,
  type CodexUpsertSessionResponse,
  type CodexWorkbenchStatusResponse
} from '@luxicode/codex-shared';
import type { CodexBackendEnv } from '../config/env';
import { InMemorySessionStore } from '../storage/in-memory-session-store';
import type { CodexAppServerBridge } from './codex-app-server-bridge';

export interface CodexWorkbenchState {
  getStatus(): Promise<CodexWorkbenchStatusResponse>;
  nextEvent(): CodexAgentEvent;
  setAuthMode(mode: CodexAuthMode): void;
  upsertSession(session: CodexSessionSummary): Promise<CodexUpsertSessionResponse>;
}

const RATE_LIMIT_STEP = 3;
const RATE_LIMIT_MIN = 10;
const RATE_LIMIT_MAX = 95;

export function createCodexWorkbenchState(
  env: CodexBackendEnv,
  bridge?: CodexAppServerBridge
): CodexWorkbenchState {
  const sessionStore = new InMemorySessionStore();
  sessionStore.seed(
    mockWorkbenchData.sessions.map((session) => ({
      ...session,
      authMode: env.CODEX_DEFAULT_AUTH_MODE,
      model: env.CODEX_DEFAULT_MODEL
    }))
  );

  let usedPercent = mockWorkbenchData.rateLimits.usedPercent;
  let rateDirection: 1 | -1 = 1;
  let eventCursor = 0;
  const pendingEvents: CodexAgentEvent[] = [];
  let authMode: CodexAuthMode = env.CODEX_DEFAULT_AUTH_MODE;
  let activeThread: CodexThreadSummary | null = mockThread;
  let pendingDiffs: CodexDiffSummary[] = [...mockDiffs];

  const sharedRateLimitState: CodexRateLimitState = {
    ...mockWorkbenchData.rateLimits
  };

  function updateRateLimit(): CodexRateLimitState {
    const nextPercent = usedPercent + RATE_LIMIT_STEP * rateDirection;

    if (nextPercent >= RATE_LIMIT_MAX) {
      usedPercent = RATE_LIMIT_MAX;
      rateDirection = -1;
    } else if (nextPercent <= RATE_LIMIT_MIN) {
      usedPercent = RATE_LIMIT_MIN;
      rateDirection = 1;
    } else {
      usedPercent = nextPercent;
    }

    return {
      ...sharedRateLimitState,
      usedPercent
    };
  }

  async function buildStatus(): Promise<CodexWorkbenchStatusResponse> {
    const patch = (await bridge?.fetchWorkbenchPatch()) ?? null;

    return {
      ok: true,
      data: {
        ...mockWorkbenchData,
        authMode: patch?.authMode ?? authMode,
        statusLabel: patch?.statusLabel ?? 'Agent ready (in-memory backend)',
        workspace: patch?.workspace ?? (mockWorkbenchData.workspace
          ? {
              ...mockWorkbenchData.workspace,
              root: process.cwd()
            }
          : null),
        rateLimits:
          patch?.rateLimits ??
          {
            ...sharedRateLimitState,
            usedPercent
          },
        sessions: patch?.sessions ?? sessionStore.list(),
        activeThread: patch?.activeThread ?? activeThread,
        pendingDiffs: patch?.pendingDiffs ?? pendingDiffs
      }
    };
  }

  function nextEvent(): CodexAgentEvent {
    const queuedEvent = pendingEvents.shift();
    if (queuedEvent) {
      return queuedEvent;
    }

    const sessions = sessionStore.list();
    const eventType = eventCursor % 5;
    eventCursor += 1;

    if (eventType === 0) {
      return { type: 'agent.status', status: 'ready' };
    }

    if (eventType === 1) {
      return {
        type: 'auth.rate_limits.updated',
        value: updateRateLimit()
      };
    }

    if (eventType === 2 && activeThread) {
      const message: CodexThreadMessage = {
        id: `msg_live_${eventCursor}`,
        role: eventCursor % 2 === 0 ? 'assistant' : 'user',
        content: eventCursor % 2 === 0 ? 'Applied live patch suggestion.' : 'Please summarize this diff.',
        createdAt: new Date().toISOString()
      };

      activeThread = {
        ...activeThread,
        messages: [...activeThread.messages, message],
        updatedAt: message.createdAt
      };

      return {
        type: 'thread.message.added',
        threadId: activeThread.id,
        message
      };
    }

    if (eventType === 3 && pendingDiffs.length > 0) {
      const nextDiff = pendingDiffs[0];
      const updatedDiff: CodexDiffSummary = {
        ...nextDiff,
        updatedAt: new Date().toISOString()
      };
      pendingDiffs = [updatedDiff, ...pendingDiffs.slice(1)];

      return {
        type: 'diff.updated',
        diff: updatedDiff
      };
    }

    if (sessions.length === 0) {
      return { type: 'agent.status', status: 'ready' };
    }

    const session = sessions[eventCursor % sessions.length];
    const updatedSession = {
      ...session,
      lastUpdatedAt: new Date().toISOString()
    };
    sessionStore.upsert(updatedSession);

    return {
      type: 'session.updated',
      session: updatedSession
    };
  }

  async function upsertSession(session: CodexSessionSummary): Promise<CodexUpsertSessionResponse> {
    const normalizedSession: CodexSessionSummary = {
      ...session,
      lastUpdatedAt: session.lastUpdatedAt || new Date().toISOString()
    };

    const runtimeResponse = await bridge?.upsertSession(normalizedSession);
    const resultingSession = runtimeResponse?.session ?? normalizedSession;
    setAuthMode(resultingSession.authMode);
    sessionStore.upsert(resultingSession);
    pendingEvents.push({ type: 'session.updated', session: resultingSession });

    return {
      ok: true,
      session: resultingSession
    };
  }

  return {
    getStatus: buildStatus,
    nextEvent,
    setAuthMode,
    upsertSession
  };

  function setAuthMode(mode: CodexAuthMode): void {
    if (mode === undefined || mode === authMode) return;
    authMode = mode;
    pendingEvents.push({ type: 'auth.mode.changed', mode });
  }
}

