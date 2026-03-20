import {
  CODEX_WORKBENCH_EVENTS_PATH,
  type CodexAgentEvent
} from '@luxicode/codex-shared';
import type { FastifyInstance } from 'fastify';
import type { CodexAppServerEventsBridge } from '../services/codex-app-server-events-bridge';
import type { CodexWorkbenchState } from '../services/workbench-state';

const EVENT_INTERVAL_MS = 4000;
const KEEP_ALIVE_INTERVAL_MS = 15000;

function toSseChunk(event: CodexAgentEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}

export async function registerWorkbenchEventsRoute(
  app: FastifyInstance,
  state: CodexWorkbenchState,
  eventsBridge?: CodexAppServerEventsBridge
): Promise<void> {
  app.get(CODEX_WORKBENCH_EVENTS_PATH, async (request, reply) => {
    const requestOrigin =
      typeof request.headers.origin === 'string' ? request.headers.origin : 'http://localhost:4321';

    reply.hijack();
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      Connection: 'keep-alive',
      'Cache-Control': 'no-cache, no-transform',
      'Access-Control-Allow-Origin': requestOrigin,
      Vary: 'Origin'
    });

    const upstreamConnection = await eventsBridge?.connect();
    if (upstreamConnection?.response?.body) {
      const reader = upstreamConnection.response.body.getReader();

      request.raw.on('close', () => {
        upstreamConnection.close();
        void reader.cancel().catch(() => undefined);

        if (!reply.raw.destroyed) {
          reply.raw.end();
        }
      });

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            reply.raw.write(Buffer.from(value));
          }
        }
      } finally {
        upstreamConnection.close();
        if (!reply.raw.destroyed) {
          reply.raw.end();
        }
      }

      return;
    }

    reply.raw.write(toSseChunk({ type: 'agent.status', status: 'starting' }));
    reply.raw.write(toSseChunk({ type: 'agent.status', status: 'ready' }));

    const eventInterval = setInterval(() => {
      reply.raw.write(toSseChunk(state.nextEvent()));
    }, EVENT_INTERVAL_MS);

    const keepAliveInterval = setInterval(() => {
      reply.raw.write(': ping\n\n');
    }, KEEP_ALIVE_INTERVAL_MS);

    request.raw.on('close', () => {
      clearInterval(eventInterval);
      clearInterval(keepAliveInterval);

      if (!reply.raw.destroyed) {
        reply.raw.end();
      }
    });
  });
}

