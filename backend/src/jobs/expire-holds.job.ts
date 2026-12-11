import cron from 'node-cron';

import { BookingStatus } from '../generated/prisma/client.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import { emitSlotUpdated } from '../lib/socket.js';

// Every line this job logs carries `job: 'expire-holds'`, so its runs can be filtered in the logs.
const log = logger.child({ job: 'expire-holds' });

/**
 * Turns lapsed holds (PENDING past holdExpiresAt) into EXPIRED. Returns how many it changed.
 *
 * One UPDATE for all of them, and the `status: PENDING` condition makes it safe to race with a
 * cancel or a payment: a row that changed status in the meantime simply no longer matches.
 * Running it twice in a row is harmless (the second run finds nothing): the job is idempotent.
 *
 * `updateManyAndReturn` (UPDATE … RETURNING) hands back exactly the rows this UPDATE changed, so
 * we announce those slots and no others. A separate SELECT first could race with a payment.
 */
export async function expireStaleHolds(now = new Date()): Promise<number> {
  const expired = await prisma.booking.updateManyAndReturn({
    where: { status: BookingStatus.PENDING, holdExpiresAt: { lte: now } },
    data: { status: BookingStatus.EXPIRED },
    select: { courtId: true, startsAt: true },
  });
  for (const hold of expired) emitSlotUpdated(hold.courtId, hold.startsAt);
  return expired.length;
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
        if (count > 0) log.info(`expired ${count} hold(s)`);
      } catch (error) {
        // A failed run (e.g. DB briefly down) must not crash the API; the next minute retries.
        log.error({ err: error }, 'job run failed');
      }
    },
    // Skip a run if the previous one is somehow still going, instead of piling up.
    { name: 'expire-holds', noOverlap: true },
  );
}
