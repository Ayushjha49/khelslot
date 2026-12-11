import { startBookingRemindersJob } from './booking-reminders.job.js';
import { startCompleteBookingsJob } from './complete-bookings.job.js';
import { startCleanupRefreshTokensJob } from './cleanup-refresh-tokens.job.js';
import { startExpireHoldsJob } from './expire-holds.job.js';
import { startRecheckPaymentsJob } from './recheck-payments.job.js';

/**
 * Every background job, started once from server.ts (never from app.ts, which tests import).
 * They run inside the API process; each is idempotent or claims its rows first, so even several
 * API instances running them at the same time stay correct.
 */
export function startJobs() {
  startExpireHoldsJob();
  startBookingRemindersJob();
  startRecheckPaymentsJob();
  startCleanupRefreshTokensJob();
  startCompleteBookingsJob();
}
