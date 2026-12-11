import { VenueStatus, type Prisma } from '../../generated/prisma/client.js';
import { logger } from '../../lib/logger.js';
import { sendEmail, type EmailMessage } from '../../lib/mailer.js';
import { prisma } from '../../lib/prisma.js';
import {
  bookingCancelledOwnerEmail,
  bookingCancelledPlayerEmail,
  bookingConfirmedOwnerEmail,
  bookingConfirmedPlayerEmail,
  bookingReminderEmail,
  type BookingEmailData,
  venueApprovedEmail,
  venueRejectedEmail,
} from './notification-templates.js';

/**
 * Booking emails. The rule for callers: notify AFTER the transaction has committed (never email
 * about a change that might still roll back), and through `fireAndForget`, so the HTTP response
 * neither waits for the mail server nor fails when it is down.
 */

export const bookingEmailInclude = {
  user: { select: { name: true, email: true, phone: true } },
  court: {
    select: {
      name: true,
      venue: {
        select: {
          id: true,
          name: true,
          address: true,
          owner: { select: { name: true, email: true } },
        },
      },
    },
  },
} satisfies Prisma.BookingInclude;

export type BookingForEmail = Prisma.BookingGetPayload<{ include: typeof bookingEmailInclude }>;

/** Null for walk-ins: no account, so no email address to write to. */
export function toBookingEmailData(booking: BookingForEmail): BookingEmailData | null {
  if (!booking.user) return null;
  const { venue } = booking.court;
  return {
    bookingId: booking.id,
    venueId: venue.id,
    venueName: venue.name,
    venueAddress: venue.address,
    courtName: booking.court.name,
    startsAt: booking.startsAt,
    endsAt: booking.endsAt,
    pricePaisa: booking.pricePaisa,
    player: booking.user,
    owner: venue.owner,
  };
}

async function loadBookingEmailData(bookingId: string): Promise<BookingEmailData | null> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: bookingEmailInclude,
  });
  return booking ? toBookingEmailData(booking) : null;
}

/**
 * Sends several emails side by side. One failing (bad address, server hiccup) doesn't stop the
 * others; the failures are reported together at the end.
 */
async function sendAll(messages: EmailMessage[]): Promise<void> {
  const results = await Promise.allSettled(messages.map((message) => sendEmail(message)));
  const failures = results.filter((result) => result.status === 'rejected');
  if (failures.length > 0) {
    throw new AggregateError(
      failures.map((failure) => failure.reason),
      `${failures.length} of ${messages.length} email(s) failed`,
    );
  }
}

/** Payment confirmed a booking: tell the player (receipt) and the venue owner (new paid booking). */
export async function notifyBookingConfirmed(bookingId: string): Promise<void> {
  const data = await loadBookingEmailData(bookingId);
  if (!data) return;
  await sendAll([bookingConfirmedPlayerEmail(data), bookingConfirmedOwnerEmail(data)]);
}

/** A player cancelled a paid booking: both sides need to know, and a refund is owed. */
export async function notifyBookingCancelled(bookingId: string): Promise<void> {
  const data = await loadBookingEmailData(bookingId);
  if (!data) return;
  await sendAll([bookingCancelledPlayerEmail(data), bookingCancelledOwnerEmail(data)]);
}

/** The 2-hour reminder; the job has already loaded the booking, so no second query. */
export async function sendBookingReminder(booking: BookingForEmail): Promise<void> {
  const data = toBookingEmailData(booking);
  if (!data) return;
  await sendEmail(bookingReminderEmail(data));
}

/** An admin decided on a venue: tell its owner (with the reason, if rejected). */
export async function notifyVenueDecision(venueId: string): Promise<void> {
  const venue = await prisma.venue.findUnique({
    where: { id: venueId },
    select: {
      id: true,
      name: true,
      slug: true,
      status: true,
      rejectionReason: true,
      owner: { select: { name: true, email: true } },
    },
  });
  // Read the status now rather than trusting the caller: if a second admin reversed the decision
  // in the meantime, the owner hears the current one.
  if (!venue || venue.status === VenueStatus.PENDING_APPROVAL) return;
  const data = {
    venueId: venue.id,
    venueName: venue.name,
    venueSlug: venue.slug,
    owner: venue.owner,
    reason: venue.rejectionReason,
  };
  await sendEmail(
    venue.status === VenueStatus.APPROVED ? venueApprovedEmail(data) : venueRejectedEmail(data),
  );
}

/**
 * Starts slow, unimportant-to-the-caller work without waiting for it. Errors are logged, never
 * thrown: an unhandled rejection would crash the Node process.
 *
 * The honest limits: if the process stops before the email is sent, or the mail server is down,
 * the email is lost (no retry). The production answer is a queue (an outbox table or BullMQ on
 * Redis) that stores the job first and retries it.
 */
export function fireAndForget(work: Promise<unknown>, label: string): void {
  work.catch((error: unknown) => {
    logger.error({ err: error, label }, 'notification failed');
  });
}
