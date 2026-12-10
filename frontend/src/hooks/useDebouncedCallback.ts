import { useEffect, useMemo, useRef } from 'react';

/**
 * Returns a function that runs `callback` only after `delayMs` without another call.
 * Used for search-as-you-type: one request when the typing pauses, not one per keystroke.
 */
export function useDebouncedCallback<Args extends unknown[]>(
  callback: (...args: Args) => void,
  delayMs: number,
) {
  // Always call the LATEST callback, without making a new debounced function on every render
  // (a new one would forget the pending timer).
  const callbackRef = useRef(callback);
  useEffect(() => {
    callbackRef.current = callback;
  });

  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Don't fire into an unmounted page.
  useEffect(() => () => clearTimeout(timerRef.current), []);

  return useMemo(
    () =>
      (...args: Args) => {
        clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => callbackRef.current(...args), delayMs);
      },
    [delayMs],
  );
}
