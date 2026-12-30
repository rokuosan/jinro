import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { GameState } from "../../shared/game/index.ts";
import type { LiveTimerState } from "../../shared/live/index.ts";
import { soundscape } from "../audio/soundscape.ts";

export interface DiscussionTimerController {
  readonly timer: LiveTimerState | null;
  readonly toggle: () => void;
  readonly adjust: (deltaSeconds: number) => void;
  readonly reset: () => void;
}

export function useDiscussionTimer(gameState: GameState | null): DiscussionTimerController {
  const activeDay = gameState?.phase.kind === "day_discussion" ? gameState.phase.day : null;
  const activeDuration =
    gameState?.phase.kind === "day_discussion" ? gameState.phase.durationSeconds : null;

  const [storedTimer, setStoredTimer] = useState<LiveTimerState | null>(null);

  const timer: LiveTimerState | null = useMemo(() => {
    if (activeDay === null || activeDuration === null) {
      return null;
    }
    if (storedTimer !== null && storedTimer.day === activeDay) {
      return storedTimer;
    }
    return { day: activeDay, running: true, remainingSeconds: activeDuration };
  }, [activeDay, activeDuration, storedTimer]);

  const timerRef = useRef<LiveTimerState | null>(timer);
  useEffect(() => {
    timerRef.current = timer;
  }, [timer]);

  const isRunning = timer?.running ?? false;
  const currentDay = timer?.day ?? null;

  useEffect(() => {
    if (!isRunning || currentDay === null) {
      return;
    }
    const interval = window.setInterval(() => {
      const current = timerRef.current;
      if (current === null || !current.running || current.day !== currentDay) {
        return;
      }
      if (current.remainingSeconds <= 1) {
        soundscape.play("warn");
        setStoredTimer({ ...current, running: false, remainingSeconds: 0 });
        return;
      }
      const next = current.remainingSeconds - 1;
      if (next === 60 || next === 30) {
        soundscape.play("warn");
      } else if (next <= 10) {
        soundscape.play("tick");
      }
      setStoredTimer({ ...current, remainingSeconds: next });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isRunning, currentDay]);

  const toggle = useCallback(() => {
    const current = timerRef.current;
    if (current === null) {
      return;
    }
    if (!current.running && current.remainingSeconds === 0) {
      setStoredTimer({ ...current, running: true, remainingSeconds: 60 });
      return;
    }
    setStoredTimer({ ...current, running: !current.running });
  }, []);

  const adjust = useCallback((deltaSeconds: number) => {
    const current = timerRef.current;
    if (current === null) {
      return;
    }
    const next = Math.max(0, Math.min(3600, current.remainingSeconds + deltaSeconds));
    setStoredTimer({ ...current, remainingSeconds: next });
  }, []);

  const reset = useCallback(() => {
    if (activeDay === null || activeDuration === null) {
      return;
    }
    setStoredTimer({
      day: activeDay,
      running: false,
      remainingSeconds: activeDuration,
    });
  }, [activeDay, activeDuration]);

  return { timer, toggle, adjust, reset };
}
