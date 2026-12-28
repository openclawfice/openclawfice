'use client';

import { useEffect, useRef, useState } from 'react';
import {
  parseOfficeEventMessage,
  type OfficeEvent,
} from '../lib/realtime-bus';

export function useOfficeStream(
  onEvent: (event: OfficeEvent) => void,
  enabled = true,
): { connected: boolean; authenticated: boolean; sessionChecked: boolean; lastEvent: OfficeEvent | null } {
  const onEventRef = useRef(onEvent);
  const [connected, setConnected] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [lastEvent, setLastEvent] = useState<OfficeEvent | null>(null);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (!enabled) {
      setConnected(false);
      setAuthenticated(false);
      setSessionChecked(true);
      return;
    }

    const controller = new AbortController();
    let source: EventSource | null = null;
    setSessionChecked(false);

    fetch('/api/auth/get-session', { credentials: 'include', signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error(`Session check failed (${response.status}).`);
        return response.json();
      })
      .then(session => {
        if (controller.signal.aborted) return;
        setSessionChecked(true);
        if (!session) {
          setAuthenticated(false);
          return;
        }

        setAuthenticated(true);
        source = new EventSource('/api/office/stream', { withCredentials: true });
        source.onopen = () => setConnected(true);
        source.onerror = () => setConnected(false);
        source.onmessage = message => {
          try {
            const event = parseOfficeEventMessage(message.data);
            setLastEvent(event);
            onEventRef.current(event);
          } catch (error) {
            console.error('Failed to process office stream event:', error);
          }
        };
      })
      .catch(error => {
        if (controller.signal.aborted) return;
        setSessionChecked(true);
        console.error('Failed to check office stream session:', error);
      });

    return () => {
      controller.abort();
      source?.close();
      setConnected(false);
    };
  }, [enabled]);

  return { connected, authenticated, sessionChecked, lastEvent };
}
