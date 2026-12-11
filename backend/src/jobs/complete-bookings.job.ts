import cron from 'node-cron';

import { BookingStatus } from '../generated/prisma/client.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';

// Every line this job logs carries `job: 'complete-bookings'`, so its runs can be filtered in the logs.
const log = logger.child({ job: 'complete-bookings' });

/**
 * How long after a game ends the owner has to mark it a NO_SHOW before it counts as played.
 * COMPLETED is final, so marking it any earlier would take the no-show button away from the owner.
 */
export const AUTO_COMPLETE_AFTER_HOURS = 24;
const AUTO_COMPLETE_AFTER_MS = AUTO_COMPLETE_AFTER_HOURS * 60 * 60_000;

/**
 * Marks CONFIRMED bookings that ended more than AUTO_COMPLETE_AFTER_HOURS ago COMPLETED, and
 * returns how many. Without it, a booking the owner never marks would stay CONFIRMED forever and
 * its player could never review the venue (reviews need COMPLETED).
 *
 * CONFIRMED → COMPLETED is an allowed transition (booking-status.ts). The `status: CONFIRMED`
 * condition makes the single UPDATE race-safe and idempotent, like expire-holds: a booking the
 * owner marked NO_SHOW a moment ago simply no longer matches.
 */
export async function completeFinishedBookings(now = new Date()): Promise<number> {
  const { count } = await prisma.booking.updateMany({
    where: {
      status: BookingStatus.CONFIRMED,
      endsAt: { lte: new Date(now.getTime() - AUTO_COMPLETE_AFTER_MS) },
    },
    data: { status: BookingStatus.COMPLETED },
  });
  return count;
}

/** Every 15 minutes. Nothing is waiting on it to the minute: it only opens the review button. */
export function startCompleteBookingsJob() {
  return cron.schedule(
    '*/15 * * * *',
    async () => {
      try {
        const count = await completeFinishedBookings();
        if (count > 0) log.info(`completed ${count} booking(s)`);
      } catch (error) {
        log.error({ err: error }, 'job run failed');
      }
    },
    { name: 'complete-bookings', noOverlap: true },
  );
}
