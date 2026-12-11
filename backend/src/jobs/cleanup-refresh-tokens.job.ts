import cron from 'node-cron';

import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import { KATHMANDU_TIMEZONE } from '../lib/time.js';

// Every line this job logs carries `job: 'cleanup-refresh-tokens'`, so its runs can be filtered in the logs.
const log = logger.child({ job: 'cleanup-refresh-tokens' });

/**
 * Deletes refresh tokens past their expiry. Every login and every refresh adds a row (rotation
 * revokes the old one, it doesn't delete it), so without this the table only grows.
 *
 * Revoked tokens are kept until they expire on purpose: a revoked token that shows up again is
 * how reuse (a stolen token) is detected, and that check is only worth something while the token
 * could still have been valid. After expiry it's dead either way.
 */
export async function deleteExpiredRefreshTokens(now = new Date()): Promise<number> {
  const { count } = await prisma.refreshToken.deleteMany({ where: { expiresAt: { lt: now } } });
  return count;
}

/** Daily at 03:00 Kathmandu time, when nobody is booking. */
export function startCleanupRefreshTokensJob() {
  return cron.schedule(
    '0 3 * * *',
    async () => {
      try {
        const count = await deleteExpiredRefreshTokens();
        log.info(`deleted ${count} expired token(s)`);
      } catch (error) {
        log.error({ err: error }, 'job run failed');
      }
    },
    { name: 'cleanup-refresh-tokens', noOverlap: true, timezone: KATHMANDU_TIMEZONE },
  );
}
