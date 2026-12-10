import { useEffect, useRef } from 'react';

import { useNow } from '../../hooks/useNow';

type HoldCountdownProps = {
  holdExpiresAt: string;
  /** Called once when the timer reaches 0:00, e.g. to refetch the booking from the server. */
  onExpire: () => void;
};

/**
 * "9:41 left to pay". Display only: the server decides when a hold expires (it compares
 * holdExpiresAt with its own clock), so a wrong clock on this device can only mislead the
 * countdown, never keep a slot longer.
 */
export function HoldCountdown({ holdExpiresAt, onExpire }: HoldCountdownProps) {
  const now = useNow(1000);
  const remainingMs = Math.max(0, new Date(holdExpiresAt).getTime() - now.getTime());
  const isOver = remainingMs === 0;

  // A ref, so a new onExpire function on every parent render doesn't fire it again.
  const onExpireRef = useRef(onExpire);
  useEffect(() => {
    onExpireRef.current = onExpire;
  });
  useEffect(() => {
    if (isOver) onExpireRef.current();
  }, [isOver]);

  const totalSeconds = Math.ceil(remainingMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');

  return (
    <p className="text-sm text-warning-ink" role="timer" aria-live="off">
      <span className="font-display text-3xl font-bold tabular-nums">
        {minutes}:{seconds}
      </span>{' '}
      {isOver ? 'Hold expired' : 'left to pay before the slot is released'}
    </p>
  );
}
