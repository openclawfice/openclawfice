import { toNextJsHandler } from 'better-auth/next-js';
import { auth, ensureAuthDatabase } from '../../../../lib/better-auth';

export const runtime = 'nodejs';

const handlers = toNextJsHandler(auth);

function withAuthDatabase(
  handler: (request: Request) => Promise<Response>,
): (request: Request) => Promise<Response> {
  return async request => {
    await ensureAuthDatabase();
    return handler(request);
  };
}

export const GET = withAuthDatabase(handlers.GET);
export const POST = withAuthDatabase(handlers.POST);
export const PATCH = withAuthDatabase(handlers.PATCH);
export const PUT = withAuthDatabase(handlers.PUT);
export const DELETE = withAuthDatabase(handlers.DELETE);
