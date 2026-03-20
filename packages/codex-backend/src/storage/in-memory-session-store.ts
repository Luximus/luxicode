import type { CodexSessionSummary } from '@luxicode/codex-shared';

export class InMemorySessionStore {
  private sessions: CodexSessionSummary[] = [];

  list(): CodexSessionSummary[] {
    return this.sessions.map((session) => ({ ...session }));
  }

  seed(sessions: CodexSessionSummary[]): void {
    this.sessions = sessions.map((session) => ({ ...session }));
  }

  upsert(session: CodexSessionSummary): void {
    const currentIndex = this.sessions.findIndex((item) => item.id === session.id);
    if (currentIndex >= 0) {
      this.sessions[currentIndex] = { ...session };
      return;
    }

    this.sessions.push({ ...session });
  }
}

