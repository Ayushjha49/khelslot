import { BookingStatus, type Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';

/**
 * Checks shared by every write that puts something on a court's timeline: a player's hold, an
 * owner's walk-in, an owner's block. They run INSIDE a transaction, after lockCourt().
 */

/** Name of the exclusion constraint in migration 20261210152608_add_booking_overlap_constraint. */
export const NO_OVERLAP_CONSTRAINT = 'bookings_no_overlap';

export const slotTakenError = () =>
  new AppError(409, 'Sorry, someone else just took this slot', 'SLOT_TAKEN');

/** A conditional status update matched no row: someone changed the booking in between. */
export const bookingChangedError = () =>
  new AppError(409, 'This booking just changed. Refresh and try again.', 'BOOKING_CHANGED');

type Interval = { startsAt: Date; endsAt: Date };

/** Same half-open overlap rule as the slot engine: start < otherEnd AND end > otherStart. */
function overlapping(interval: Interval) {
  return { startsAt: { lt: interval.endsAt }, endsAt: { gt: interval.startsAt } };
}

/**
 * Row lock on the court. Every timeline write for one court takes it first, so they run one after
 * another instead of side by side:
 *   - two conflicting booking INSERTs can't deadlock each other (each waiting on the other's
 *     uncommitted row ends in Postgres aborting one with 40P01 instead of a clean 23P01);
 *   - a block and a booking can't both pass their "is anything in the way?" check at the same
 *     instant. The exclusion constraint only covers bookings vs bookings, so for blocks this lock
 *     IS the guard.
 */
export async function lockCourt(tx: Prisma.TransactionClient, courtId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM courts WHERE id = ${courtId}::uuid FOR UPDATE`;
}

/**
 * The slot engine already refuses blocked slots, but it looks outside the transaction: an owner
 * may have blocked the time a moment later. Under the court lock this answer is final.
 */
export async function assertNotBlocked(
  tx: Prisma.TransactionClient,
  courtId: string,
  interval: Interval,
): Promise<void> {
  const blockCount = await tx.block.count({ where: { courtId, ...overlapping(interval) } });
  if (blockCount > 0) {
    throw new AppError(409, 'The venue has closed this slot', 'SLOT_UNAVAILABLE');
  }
}

/**
 * A hold that lapsed less than a minute ago is still PENDING (the cron job hasn't run yet), so the
 * exclusion constraint would still count it. Expire the ones in the way first.
 */
export async function expireLapsedHolds(
  tx: Prisma.TransactionClient,
  courtId: string,
  interval: Interval,
  now: Date,
): Promise<void> {
  await tx.booking.updateMany({
    where: {
      courtId,
      status: BookingStatus.PENDING,
      holdExpiresAt: { lte: now },
      ...overlapping(interval),
    },
    data: { status: BookingStatus.EXPIRED },
  });
}

/** How many live bookings (a running hold or confirmed) overlap the interval. */
export async function countLiveBookings(
  tx: Prisma.TransactionClient,
  courtId: string,
  interval: Interval,
  now: Date,
): Promise<number> {
  return tx.booking.count({
    where: {
      courtId,
      ...overlapping(interval),
      OR: [
        { status: BookingStatus.CONFIRMED },
        { status: BookingStatus.PENDING, holdExpiresAt: { gt: now } },
      ],
    },
  });
}
