import { useEffect, useState } from 'react';

/**
 * The current time, re-rendering the component every `intervalMs` while `isActive`.
 * For countdowns: the remaining time is always computed from the real clock, never by counting
 * ticks, so a background tab that skipped ticks still shows the right value when it wakes up.
 */
export function useNow(intervalMs: number, isActive = true): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!isActive) return;
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs, isActive]);

  return now;
}
