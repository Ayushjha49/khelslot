import { BookingStatus } from '../../generated/prisma/client.js';

/**
 * The booking state machine. Pure (no DB, `now` is a parameter), so it's unit-tested on its own.
 *
 *   PENDING ──► CONFIRMED ──► COMPLETED
 *      │          ▲    │
 *      ├──► EXPIRED    └──► CANCELLED
 *      └──► CANCELLED
 *
 * EXPIRED → CONFIRMED exists for one case only: a Khalti payment that completes after the hold
 * ran out (a payment link lives 60 minutes, a hold 10). If nobody took the slot meanwhile, the
 * booking is confirmed; the payments service checks that under the court lock, and the exclusion
 * constraint backs it up. If the slot is gone, the payment is marked REFUND_REQUIRED instead.
 *
 * CANCELLED and COMPLETED are final: nothing leaves them. Every status change in the app
 * goes through canTransition(), so an impossible jump (EXPIRED → CONFIRMED, say a late payment)
 * is refused in one place instead of being re-checked ad hoc in each service.
 */
const ALLOWED_TRANSITIONS: Record<BookingStatus, readonly BookingStatus[]> = {
  PENDING: [BookingStatus.CONFIRMED, BookingStatus.EXPIRED, BookingStatus.CANCELLED],
  CONFIRMED: [BookingStatus.CANCELLED, BookingStatus.COMPLETED],
  COMPLETED: [],
  CANCELLED: [],
  EXPIRED: [BookingStatus.CONFIRMED], // late payment, see above
};

export function canTransition(from: BookingStatus, to: BookingStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

/** How long a player has to pay before the slot is released. */
export const HOLD_DURATION_MINUTES = 10;

/** A player may hold at most this many unpaid slots at once, so nobody can sit on a whole evening. */
export const MAX_ACTIVE_HOLDS_PER_PLAYER = 2;

/** A confirmed booking can be cancelled up to this many hours before it starts. */
export const FREE_CANCELLATION_HOURS = 6;

const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;

export function getHoldExpiresAt(now: Date): Date {
  return new Date(now.getTime() + HOLD_DURATION_MINUTES * MS_PER_MINUTE);
}

type BookingState = { status: BookingStatus; holdExpiresAt: Date | null };

/**
 * The status as the player should see it right now. The cron job marks expired holds EXPIRED
 * once a minute, so a PENDING row can already be past its expiry in between: report it as
 * EXPIRED immediately instead of showing a countdown at 0:00 for up to a minute.
 * (Same reasoning as the slot engine, which already treats such holds as free.)
 */
export function getEffectiveStatus(booking: BookingState, now: Date): BookingStatus {
  if (
    booking.status === BookingStatus.PENDING &&
    booking.holdExpiresAt !== null &&
    booking.holdExpiresAt <= now
  ) {
    return BookingStatus.EXPIRED;
  }
  return booking.status;
}

/** The last moment a confirmed booking can still be cancelled. */
export function getCancellationDeadline(startsAt: Date): Date {
  return new Date(startsAt.getTime() - FREE_CANCELLATION_HOURS * MS_PER_HOUR);
}

export type CancellationCheck =
  { canCancel: true } | { canCancel: false; reason: string; code: string };

/**
 * The cancellation rule:
 *   - a running hold can always be released (nothing was paid);
 *   - a confirmed booking can be cancelled until FREE_CANCELLATION_HOURS before it starts;
 *     after that the venue may already have turned other players away, so it's refused;
 *   - anything else (expired, completed, already cancelled) can't be cancelled.
 */
export function checkCancellation(
  booking: BookingState & { startsAt: Date },
  now: Date,
): CancellationCheck {
  const status = getEffectiveStatus(booking, now);
  if (!canTransition(status, BookingStatus.CANCELLED)) {
    return {
      canCancel: false,
      reason: `This booking is ${status.toLowerCase()} and can't be cancelled`,
      code: 'INVALID_TRANSITION',
    };
  }
  if (status === BookingStatus.CONFIRMED && now > getCancellationDeadline(booking.startsAt)) {
    return {
      canCancel: false,
      reason: `Bookings can only be cancelled up to ${FREE_CANCELLATION_HOURS} hours before they start. Please call the venue.`,
      code: 'CANCELLATION_WINDOW_CLOSED',
    };
  }
  return { canCancel: true };
}
