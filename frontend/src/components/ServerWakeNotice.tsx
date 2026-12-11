import { useIsFetching } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { useAuth } from '../hooks/useAuth';

/** Normal requests answer in well under a second; this long means the server is starting up. */
const SLOW_AFTER_MS = 5000;

/**
 * The API runs on a free hosting plan that puts the server to sleep after 15 idle minutes, and
 * waking it takes about a minute. Without a word, that first visit looks broken. This appears only
 * when the startup session check or some data has been loading for more than 5 seconds, and goes
 * away by itself once the server answers.
 */
export function ServerWakeNotice() {
  const { status } = useAuth();
  const fetchingCount = useIsFetching();
  const isWaiting = status === 'loading' || fetchingCount > 0;
  const [isSlow, setIsSlow] = useState(false);

  useEffect(() => {
    if (!isWaiting) return;
    const timer = setTimeout(() => setIsSlow(true), SLOW_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setIsSlow(false);
    };
  }, [isWaiting]);

  if (!isWaiting || !isSlow) return null;

  return (
    // role="status": screen readers announce it politely, without interrupting.
    <div
      role="status"
      className="border-b border-border bg-warning-soft px-4 py-2 text-center text-sm text-warning-ink"
    >
      Waking up the server. On the free hosting plan this can take up to a minute after a quiet
      spell, thanks for waiting.
    </div>
  );
}
