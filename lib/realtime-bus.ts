export interface OfficeChatMessage {
  from: string;
  text: string;
  ts: number;
}

export interface GridPosition {
  x: number;
  y: number;
}

export interface OfficeEventPayloads {
  avatar_moved: {
    agentId: string;
    from?: { room?: string; position?: GridPosition };
    to: { room?: string; position?: GridPosition };
  };
  speech_dispatched: {
    message: OfficeChatMessage;
  };
  furniture_updated: {
    action: 'layout_changed' | 'interaction_started' | 'interaction_ended';
    furnitureId?: string;
    layout?: Record<string, unknown>;
  };
}

export type OfficeEventInput = {
  [Type in keyof OfficeEventPayloads]: {
    type: Type;
    payload: OfficeEventPayloads[Type];
  };
}[keyof OfficeEventPayloads];

export type OfficeEvent = OfficeEventInput & { timestamp: number };
export type OfficeEventListener = (event: OfficeEvent) => void;

const globalWithListeners = globalThis as typeof globalThis & {
  __openclawficeOfficeEventListeners?: Set<OfficeEventListener>;
};
const listeners = globalWithListeners.__openclawficeOfficeEventListeners
  || (globalWithListeners.__openclawficeOfficeEventListeners = new Set<OfficeEventListener>());

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isGridPosition(value: unknown): value is GridPosition {
  return isRecord(value) && typeof value.x === 'number' && typeof value.y === 'number';
}

export function isOfficeEvent(value: unknown): value is OfficeEvent {
  if (!isRecord(value) || typeof value.timestamp !== 'number' || !isRecord(value.payload)) {
    return false;
  }

  if (value.type === 'avatar_moved') {
    const payload = value.payload;
    const from = payload.from;
    const to = payload.to;
    return typeof payload.agentId === 'string'
      && isRecord(to)
      && (to.room === undefined || typeof to.room === 'string')
      && (to.position === undefined || isGridPosition(to.position))
      && (from === undefined || (
        isRecord(from)
        && (from.room === undefined || typeof from.room === 'string')
        && (from.position === undefined || isGridPosition(from.position))
      ));
  }

  if (value.type === 'speech_dispatched') {
    const message = value.payload.message;
    return isRecord(message)
      && typeof message.from === 'string'
      && typeof message.text === 'string'
      && typeof message.ts === 'number';
  }

  if (value.type === 'furniture_updated') {
    const payload = value.payload;
    return (
      payload.action === 'layout_changed'
      || payload.action === 'interaction_started'
      || payload.action === 'interaction_ended'
    ) && (payload.furnitureId === undefined || typeof payload.furnitureId === 'string')
      && (payload.layout === undefined || isRecord(payload.layout));
  }

  return false;
}

export function parseOfficeEventMessage(data: string): OfficeEvent {
  const parsed: unknown = JSON.parse(data);
  if (!isOfficeEvent(parsed)) {
    throw new Error('Invalid office stream event payload.');
  }
  return parsed;
}

export function subscribeToOfficeEvents(listener: OfficeEventListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function publishOfficeEvent(event: OfficeEventInput): OfficeEvent {
  const publishedEvent = { ...event, timestamp: Date.now() } as OfficeEvent;

  for (const listener of listeners) {
    try {
      listener(publishedEvent);
    } catch (error) {
      console.error('Office realtime event listener failed:', error);
    }
  }

  return publishedEvent;
}

export function formatOfficeEventMessage(event: OfficeEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}
