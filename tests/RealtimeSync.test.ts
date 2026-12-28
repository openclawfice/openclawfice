import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getSession } = vi.hoisted(() => ({
  getSession: vi.fn(),
}));

vi.mock('../lib/better-auth', () => ({
  auth: { api: { getSession } },
  ensureAuthDatabase: vi.fn().mockResolvedValue(undefined),
}));

import { GET } from '../app/api/office/stream/route';
import {
  formatOfficeEventMessage,
  parseOfficeEventMessage,
  publishOfficeEvent,
  subscribeToOfficeEvents,
} from '../lib/realtime-bus';

describe('office realtime synchronization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('broadcasts typed events to active subscribers only', () => {
    const firstListener = vi.fn();
    const secondListener = vi.fn();
    const unsubscribeFirst = subscribeToOfficeEvents(firstListener);
    const unsubscribeSecond = subscribeToOfficeEvents(secondListener);

    const event = publishOfficeEvent({
      type: 'avatar_moved',
      payload: {
        agentId: 'nova',
        from: { room: 'lounge', position: { x: 1, y: 2 } },
        to: { room: 'work', position: { x: 3, y: 2 } },
      },
    });

    expect(firstListener).toHaveBeenCalledWith(event);
    expect(secondListener).toHaveBeenCalledWith(event);

    unsubscribeFirst();
    publishOfficeEvent({
      type: 'furniture_updated',
      payload: { action: 'interaction_started', furnitureId: 'desk-1' },
    });
    expect(firstListener).toHaveBeenCalledTimes(1);
    expect(secondListener).toHaveBeenCalledTimes(2);
    unsubscribeSecond();
  });

  it('formats SSE messages for the client parser', () => {
    const event = publishOfficeEvent({
      type: 'speech_dispatched',
      payload: { message: { from: 'Nova', text: 'Ready to pair?', ts: 1234 } },
    });
    const message = formatOfficeEventMessage(event);

    expect(message).toBe(`data: ${JSON.stringify(event)}\n\n`);
    expect(parseOfficeEventMessage(message.slice('data: '.length).trim())).toEqual(event);
    expect(() => parseOfficeEventMessage('{"type":"unknown","timestamp":1,"payload":{}}')).toThrow(
      'Invalid office stream event payload.',
    );
  });

  it('rejects stream requests without a Better Auth session', async () => {
    getSession.mockResolvedValueOnce(null);
    const request = new Request('http://localhost:3333/api/office/stream');

    const response = await GET(request);

    expect(response.status).toBe(401);
    expect(getSession).toHaveBeenCalledWith({ headers: request.headers });
  });

  it('streams events after validating a Better Auth session', async () => {
    getSession.mockResolvedValueOnce({
      session: { id: 'session-1' },
      user: { id: 'user-1' },
    });
    const response = await GET(new Request('http://localhost:3333/api/office/stream'));
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toContain('text/event-stream');

    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    await reader.read();
    const eventRead = reader.read();
    publishOfficeEvent({
      type: 'speech_dispatched',
      payload: { message: { from: 'Cipher', text: 'Hello', ts: 5678 } },
    });
    const streamed = await eventRead;

    expect(decoder.decode(streamed.value)).toContain('"type":"speech_dispatched"');
    expect(getSession).toHaveBeenCalledTimes(1);
    await reader.cancel();
  });
});
