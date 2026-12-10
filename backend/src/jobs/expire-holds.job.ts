import cron from 'node-cron';

import { BookingStatus } from '../generated/prisma/client.js';
import { prisma } from '../lib/prisma.js';

/**
 * Turns lapsed holds (PENDING past holdExpiresAt) into EXPIRED. Returns how many it changed.
 *
 * One UPDATE for all of them, and the `status: PENDING` condition makes it safe to race with a
 * cancel or a payment: a row that changed status in the meantime simply no longer matches.
 * Running it twice in a row is harmless (the second run finds nothing): the job is idempotent.
 */
export async function expireStaleHolds(now = new Date()): Promise<number> {
  const { count } = await prisma.booking.updateMany({
    where: { status: BookingStatus.PENDING, holdExpiresAt: { lte: now } },
    data: { status: BookingStatus.EXPIRED },
  });
  return count;
}

/**
 * Every minute, at second 0. The slot engine and the booking API already treat a lapsed hold as
 * free the moment it lapses, so this job only tidies the stored status: being up to a minute late
 * never blocks a slot.
 *
 * Runs inside the API process (started from server.ts, never in tests). With several API
 * instances each would run it; that's still correct because the UPDATE is idempotent.
 */
export function startExpireHoldsJob() {
  return cron.schedule(
    '* * * * *',
    async () => {
      try {
        const count = await expireStaleHolds();
        if (count > 0) console.log(`[expire-holds] expired ${count} hold(s)`);
      } catch (error) {
        // A failed run (e.g. DB briefly down) must not crash the API; the next minute retries.
        console.error('[expire-holds] failed', error);
      }
    },
    // Skip a run if the previous one is somehow still going, instead of piling up.
    { name: 'expire-holds', noOverlap: true },
  );
}
