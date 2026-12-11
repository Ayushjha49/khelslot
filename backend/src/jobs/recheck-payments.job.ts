import cron from 'node-cron';

import { PaymentStatus } from '../generated/prisma/client.js';
import { isKhaltiConfigured } from '../lib/khalti.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import { settleKhaltiPayment } from '../modules/payments/payments.service.js';

// Every line this job logs carries `job: 'recheck-payments'`, so its runs can be filtered in the logs.
const log = logger.child({ job: 'recheck-payments' });

/** Give the player time to finish on Khalti's page and come back through our callback first. */
const MIN_AGE_MS = 5 * 60_000;
/** Spread a backlog over several runs instead of firing dozens of Khalti calls at once. */
const BATCH_SIZE = 20;

/**
 * Settles payments nobody verified: the player paid but closed the tab before Khalti sent them
 * back to /payment/callback, so the verify endpoint was never called. Without this job their
 * booking would stay a hold and expire although Khalti has the money.
 *
 * Same code path as the verify endpoint (`settleKhaltiPayment`): same lookup, same row lock, same
 * late-payment policy, so a job run racing with a real verify is harmless. A link that ran out
 * unpaid comes back from Khalti as Expired and is recorded FAILED, so every INITIATED payment
 * eventually leaves this list. Returns how many payments it looked up.
 */
export async function recheckUnverifiedPayments(now = new Date()): Promise<number> {
  if (!isKhaltiConfigured()) return 0;

  const payments = await prisma.payment.findMany({
    where: {
      status: PaymentStatus.INITIATED,
      createdAt: { lte: new Date(now.getTime() - MIN_AGE_MS) },
    },
    // Oldest first, and `updatedAt` moves every time we record a "still pending" answer, so one
    // stubborn payment can't keep the rest of the batch waiting forever.
    orderBy: { updatedAt: 'asc' },
    take: BATCH_SIZE,
  });

  // One at a time: each is an HTTP call to Khalti plus a short transaction. One failure (Khalti
  // down, odd answer) is logged and the loop goes on.
  for (const payment of payments) {
    try {
      await settleKhaltiPayment(payment, now);
    } catch (error) {
      log.error({ err: error, pidx: payment.pidx }, 'payment re-check failed');
    }
  }
  return payments.length;
}

/** Every 5 minutes. */
export function startRecheckPaymentsJob() {
  return cron.schedule(
    '*/5 * * * *',
    async () => {
      try {
        const count = await recheckUnverifiedPayments();
        if (count > 0) log.info(`checked ${count} payment(s)`);
      } catch (error) {
        log.error({ err: error }, 'job run failed');
      }
    },
    { name: 'recheck-payments', noOverlap: true },
  );
}
