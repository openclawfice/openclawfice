import { auth, ensureAuthDatabase } from '../../../../lib/better-auth';
import {
  formatOfficeEventMessage,
  subscribeToOfficeEvents,
} from '../../../../lib/realtime-bus';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HEARTBEAT_INTERVAL_MS = 15_000;

export async function GET(request: Request): Promise<Response> {
  await ensureAuthDatabase();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const encoder = new TextEncoder();
  let closed = false;
  let unsubscribe = () => {};
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let controller: ReadableStreamDefaultController<Uint8Array> | undefined;

  const cleanup = () => {
    if (closed) return;
    closed = true;
    unsubscribe();
    if (heartbeat) clearInterval(heartbeat);
    request.signal.removeEventListener('abort', cleanup);
  };

  const stream = new ReadableStream<Uint8Array>({
    start(streamController) {
      controller = streamController;
      unsubscribe = subscribeToOfficeEvents(event => {
        if (closed) return;
        try {
          controller?.enqueue(encoder.encode(formatOfficeEventMessage(event)));
        } catch {
          cleanup();
        }
      });

      heartbeat = setInterval(() => {
        if (closed) return;
        try {
          controller?.enqueue(encoder.encode(': keep-alive\n\n'));
        } catch {
          cleanup();
        }
      }, HEARTBEAT_INTERVAL_MS);

      request.signal.addEventListener('abort', cleanup, { once: true });
      controller.enqueue(encoder.encode('retry: 3000\n: connected\n\n'));
    },
    cancel: cleanup,
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
