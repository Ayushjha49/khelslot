import cron from 'node-cron';

import { BookingStatus } from '../generated/prisma/client.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import {
  bookingEmailInclude,
  fireAndForget,
  sendBookingReminder,
} from '../modules/notifications/notifications.service.js';

// Every line this job logs carries `job: 'booking-reminders'`, so its runs can be filtered in the logs.
const log = logger.child({ job: 'booking-reminders' });

export const REMINDER_LEAD_MINUTES = 120;
const REMINDER_LEAD_MS = REMINDER_LEAD_MINUTES * 60_000;

/**
 * Sends the "your game starts in about 2 hours" email. Returns how many reminders it started.
 *
 * Claim first, send second: one UPDATE … RETURNING stamps `reminderSentAt` on every booking that
 * is due, and only the rows THIS update changed get an email. A second run, a restart or a second
 * API instance finds them already stamped, so a player never gets the same reminder twice.
 * The price is "at most once": if the mail server fails after the claim, that reminder is lost
 * (logged, not retried). For a reminder that's the right trade; a queue with retries would give
 * "at least once" without duplicates.
 *
 * Due = CONFIRMED, made by a player (walk-ins have no email), starting within the next 2 hours,
 * and booked BEFORE that window opened: a booking made 30 minutes before kick-off has just
 * received its confirmation email and needs no reminder on top.
 */
export async function sendDueReminders(now = new Date()): Promise<number> {
  const windowEnd = new Date(now.getTime() + REMINDER_LEAD_MS);
  const claimed = await prisma.booking.updateManyAndReturn({
    where: {
      status: BookingStatus.CONFIRMED,
      userId: { not: null },
      reminderSentAt: null,
      startsAt: { gt: now, lte: windowEnd },
    },
    data: { reminderSentAt: now },
    select: { id: true, startsAt: true, createdAt: true },
  });

  // "Booked before the window opened" compares two columns of the same row, which Prisma's
  // `where` can't express. Late bookings are claimed too (so they're never looked at again) but
  // get no email.
  const dueIds = claimed
    .filter(
      (booking) => booking.createdAt.getTime() <= booking.startsAt.getTime() - REMINDER_LEAD_MS,
    )
    .map((booking) => booking.id);
  if (dueIds.length === 0) return 0;

  const bookings = await prisma.booking.findMany({
    where: { id: { in: dueIds } },
    include: bookingEmailInclude,
  });
  for (const booking of bookings) {
    fireAndForget(sendBookingReminder(booking), `reminder for booking ${booking.id}`);
  }
  return bookings.length;
}

/** Every 5 minutes: a reminder arrives between 1 h 55 and 2 h before the game. */
export function startBookingRemindersJob() {
  return cron.schedule(
    '*/5 * * * *',
    async () => {
      try {
        const count = await sendDueReminders();
        if (count > 0) log.info(`sent ${count} reminder(s)`);
      } catch (error) {
        log.error({ err: error }, 'job run failed');
      }
    },
    { name: 'booking-reminders', noOverlap: true },
  );
}
