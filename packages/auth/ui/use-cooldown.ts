"use client";

import { useCallback, useEffect, useState } from "react";

export interface Cooldown {
  /** Seconds left. 0 when the wait is over. */
  remaining: number;
  /** Starts the wait again. */
  start: () => void;
}

/** Counts down from `seconds`. The first wait starts on mount. */
export function useCooldown(seconds: number): Cooldown {
  const [remaining, setRemaining] = useState(seconds);
  const [round, setRound] = useState(0);

  useEffect(() => {
    // A clock time, because a browser slows the timers of a background tab.
    const end = Date.now() + seconds * 1000;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) {
        clearInterval(timer);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [seconds, round]);

  const start = useCallback((): void => {
    setRemaining(seconds);
    setRound((current) => current + 1);
  }, [seconds]);

  return { remaining, start };
}
