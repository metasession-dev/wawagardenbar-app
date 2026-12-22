/**
 * @requirement REQ-143 - Alert sound rings until acknowledged
 * @srs REQ-DASH-009, REQ-SETTINGS-009
 *
 * Thin React wrapper over `AlertRingController`: one audio element per tab, fed
 * the unacknowledged alerts. The repeat logic lives in the controller (tested
 * without a browser) and uses the audio element's `ended` event, not timers,
 * so it keeps going in a hidden tab.
 */
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertRingController,
  type RingSnapshot,
  type SilenceStore,
} from '@/lib/staff-alerts/alert-ring-controller';
import type { RingAlert } from '@/lib/staff-alerts/alert-ring';

export const ALERT_SOUND_SRC = '/sounds/new-order.mp3';
const SILENCE_KEY = 'staff-alert-silenced-through';

const sessionStore: SilenceStore = {
  get() {
    try {
      const raw = window.sessionStorage.getItem(SILENCE_KEY);
      const n = raw === null ? NaN : Number(raw);
      return Number.isFinite(n) ? n : null;
    } catch {
      return null;
    }
  },
  set(value) {
    try {
      if (value === null) window.sessionStorage.removeItem(SILENCE_KEY);
      else window.sessionStorage.setItem(SILENCE_KEY, String(value));
    } catch {
      // Storage can be unavailable (private mode); silence then lasts until reload.
    }
  },
};

export interface AlertRing extends RingSnapshot {
  /** Stop the sound in this tab without acknowledging anything. */
  silence: () => void;
  /** Call from a click: lets a browser that blocked audio start it. */
  enable: () => void;
}

export function useAlertRing(
  alerts: readonly RingAlert[],
  maxRingMinutes: number
): AlertRing {
  const controller = useRef<AlertRingController | null>(null);
  const [snapshot, setSnapshot] = useState<RingSnapshot>({
    state: 'idle',
    audio: 'unknown',
  });

  // One controller (and one audio element) for the life of the component.
  useEffect(() => {
    const audio = new Audio(ALERT_SOUND_SRC);
    audio.loop = false;
    audio.preload = 'auto';
    const c = new AlertRingController({
      audio,
      store: sessionStore,
      onChange: setSnapshot,
    });
    controller.current = c;
    return () => {
      c.dispose();
      controller.current = null;
    };
  }, []);

  // Feed it the alerts. Depend on a stable key so a refetch with the same
  // alerts does not restart anything.
  const key = alerts.map((a) => `${a.id}@${a.createdAt}`).join('|');
  useEffect(() => {
    controller.current?.update(alerts, maxRingMinutes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, maxRingMinutes]);

  // Browsers allow audio only after the user has interacted with the page, so
  // while it is blocked the next click or key press tries again.
  useEffect(() => {
    if (snapshot.audio !== 'blocked') return;
    const retry = () => controller.current?.enable();
    document.addEventListener('pointerdown', retry, { once: true });
    document.addEventListener('keydown', retry, { once: true });
    return () => {
      document.removeEventListener('pointerdown', retry);
      document.removeEventListener('keydown', retry);
    };
  }, [snapshot.audio]);

  const silence = useCallback(() => controller.current?.silence(), []);
  const enable = useCallback(() => controller.current?.enable(), []);

  return { ...snapshot, silence, enable };
}
