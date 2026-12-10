import { BookingStatus, PaymentStatus, type Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { prisma } from '../../lib/prisma.js';
import { isExclusionConstraintError } from '../../lib/prisma-errors.js';
import { emitSlotUpdated, emitVenueBookingEvent } from '../../lib/socket.js';
import { getKathmanduDate } from '../../lib/time.js';
import { getCourtSlots } from '../slots/slots.service.js';
import {
  checkCancellation,
  getEffectiveStatus,
  getHoldExpiresAt,
  MAX_ACTIVE_HOLDS_PER_PLAYER,
} from './booking-status.js';
import type { VenueBookingEvent } from '../realtime/realtime.types.js';
import type { CreateBookingInput } from './bookings.schema.js';

/** Name of the exclusion constraint in migration 20261210152608_add_booking_overlap_constraint. */
const NO_OVERLAP_CONSTRAINT = 'bookings_no_overlap';

const slotTakenError = () =>
  new AppError(409, 'Sorry, someone else just took this slot', 'SLOT_TAKEN');

// What every booking response carries: enough to show it without another request.
export const bookingInclude = {
  court: {
    select: {
      id: true,
      name: true,
      venue: { select: { id: true, name: true, slug: true, area: true, address: true } },
    },
  },
  // The latest payment attempt, so the booking page can offer "check my payment again".
  payments: {
    select: { pidx: true, status: true, amountPaisa: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
    take: 1,
  },
} satisfies Prisma.BookingInclude;

type BookingWithCourt = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;

/**
 * The API's view of a booking: the status as it is NOW (a lapsed hold reads EXPIRED even before
 * the cron job runs) and whether the player may cancel it, so the UI never re-implements the rule.
 */
export function toBookingView(booking: BookingWithCourt, now: Date) {
  const {
    court,
    payments,
    userId: _userId,
    customerName: _name,
    customerPhone: _phone,
    ...rest
  } = booking;
  return {
    ...rest,
    status: getEffectiveStatus(booking, now),
    canCancel: checkCancellation(booking, now).canCancel,
    court: { id: court.id, name: court.name },
    venue: court.venue,
    latestPayment: payments[0] ?? null,
  };
}

export type BookingView = ReturnType<typeof toBookingView>;

/** The owner's view of a booking for a live notification: no player details. */
export function toVenueBookingEvent(booking: BookingView): VenueBookingEvent {
  return {
    bookingId: booking.id,
    venueId: booking.venue.id,
    courtId: booking.court.id,
    courtName: booking.court.name,
    startsAt: booking.startsAt.toISOString(),
    endsAt: booking.endsAt.toISOString(),
    pricePaisa: booking.pricePaisa,
  };
}

/**
 * Places a 10-minute hold on one slot for a player.
 *
 * Three layers, from cheapest to strongest:
 *   1. Ask the slot engine (outside any transaction). Rejects past, blocked, taken and made-up
 *      slots with a clear message, and gives us the server-side price.
 *   2. A transaction that locks the player's row, then the court's row. The player lock makes
 *      "same slot again" idempotent and the 2-hold limit race-free; the court lock queues
 *      bookings for one court so they can't deadlock each other (details at the lock).
 *   3. INSERT, guarded by the exclusion constraint. Step 1 can't stop two DIFFERENT players who
 *      both saw the slot free a millisecond ago; the constraint can, and it's the last line of
 *      defense for any code path that writes bookings. The loser gets 409 SLOT_TAKEN.
 *
 * Returns `isNew: false` when the player already holds this exact slot (a double click, a retry
 * after a dropped connection): same booking back, no error, no second row.
 */
export async function createBooking(
  userId: string,
  input: CreateBookingInput,
  now = new Date(),
): Promise<{ booking: BookingView; isNew: boolean }> {
  // 1. The slot engine decides what exists and what it costs. Also refuses a date outside the
  // booking window, and answers 404 for an inactive court or a venue that is inactive/unapproved.
  const { slots } = await getCourtSlots(input.courtId, getKathmanduDate(input.startsAt), now);
  const slot = slots.find((candidate) => candidate.startsAt.getTime() === input.startsAt.getTime());
  if (!slot) {
    throw new AppError(400, 'This court has no slot starting at that time', 'INVALID_SLOT');
  }
  if (slot.status === 'PAST') {
    throw new AppError(400, 'This slot has already started', 'SLOT_IN_PAST');
  }
  if (slot.status === 'BLOCKED') {
    throw new AppError(409, 'The venue has closed this slot', 'SLOT_UNAVAILABLE');
  }

  let result: { booking: BookingView; isNew: boolean };
  try {
    result = await prisma.$transaction(async (tx) => {
      // 2. Row lock on the player: a second request from the same player waits here until this
      // transaction commits, then sees its result. Other players are not affected.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      // Row lock on the COURT: bookings for one court now run one after another. Without it, two
      // conflicting INSERTs can each wait for the other's uncommitted row, and Postgres's deadlock
      // detector aborts one after a second (40P01) instead of a clean 23P01: a slow 500 for the
      // player. Locks are always taken user first, then court, so these two can't deadlock either.
      await tx.$queryRaw`SELECT id FROM courts WHERE id = ${input.courtId}::uuid FOR UPDATE`;

      const activeHolds = await tx.booking.findMany({
        where: { userId, status: BookingStatus.PENDING, holdExpiresAt: { gt: now } },
        include: bookingInclude,
      });

      const sameSlot = activeHolds.find(
        (hold) =>
          hold.courtId === input.courtId && hold.startsAt.getTime() === slot.startsAt.getTime(),
      );
      if (sameSlot) return { booking: toBookingView(sameSlot, now), isNew: false };

      // Checked after the "same slot" case, so a retry never trips the limit.
      if (slot.status === 'BOOKED' || slot.status === 'HELD') throw slotTakenError();

      if (activeHolds.length >= MAX_ACTIVE_HOLDS_PER_PLAYER) {
        throw new AppError(
          409,
          `You can hold at most ${MAX_ACTIVE_HOLDS_PER_PLAYER} unpaid slots at a time. Pay for or cancel one first.`,
          'TOO_MANY_HOLDS',
        );
      }

      // A hold that lapsed less than a minute ago is still PENDING (the cron job hasn't run), so
      // the constraint would still count it. Expire the ones in our way first, in this transaction.
      await tx.booking.updateMany({
        where: {
          courtId: input.courtId,
          status: BookingStatus.PENDING,
          holdExpiresAt: { lte: now },
          startsAt: { lt: slot.endsAt },
          endsAt: { gt: slot.startsAt },
        },
        data: { status: BookingStatus.EXPIRED },
      });

      // 3. The real guard. Price and end time come from the slot, never from the client.
      const booking = await tx.booking.create({
        data: {
          courtId: input.courtId,
          userId,
          startsAt: slot.startsAt,
          endsAt: slot.endsAt,
          pricePaisa: slot.pricePaisa,
          status: BookingStatus.PENDING,
          holdExpiresAt: getHoldExpiresAt(now),
        },
        include: bookingInclude,
      });
      return { booking: toBookingView(booking, now), isNew: true };
    });
  } catch (error) {
    // Caught OUTSIDE the transaction: after a failed statement Postgres aborts the whole
    // transaction, so nothing more could run inside it anyway.
    if (isExclusionConstraintError(error, NO_OVERLAP_CONSTRAINT)) throw slotTakenError();
    throw error;
  }
  // After the commit: a new hold turns the slot HELD for everyone watching this court and day.
  // A retry (isNew false) changed nothing, so there is nothing to announce.
  if (result.isNew) emitSlotUpdated(input.courtId, slot.startsAt);
  return result;
}

/** Ownership for bookings (docs/CONVENTIONS.md): 404 if missing, 403 if someone else's. */
export async function getOwnedBookingOrThrow(bookingId: string, userId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: bookingInclude,
  });
  if (!booking) {
    throw new AppError(404, 'Booking not found', 'NOT_FOUND');
  }
  if (booking.userId !== userId) {
    throw new AppError(403, 'This is not your booking', 'FORBIDDEN');
  }
  return booking;
}

export async function getMyBooking(bookingId: string, userId: string, now = new Date()) {
  return toBookingView(await getOwnedBookingOrThrow(bookingId, userId), now);
}

/** How many past bookings "My bookings" lists; older ones aren't useful there. */
const PAST_BOOKINGS_LIMIT = 50;

/**
 * The player's bookings, split the way they think about them:
 *   upcoming: still ahead and still live (a running hold or confirmed), soonest first;
 *   past:     everything else (played, cancelled, expired), most recent first.
 */
export async function getMyBookings(userId: string, now = new Date()) {
  const upcoming = await prisma.booking.findMany({
    where: {
      userId,
      endsAt: { gt: now },
      OR: [
        { status: BookingStatus.CONFIRMED },
        { status: BookingStatus.PENDING, holdExpiresAt: { gt: now } },
      ],
    },
    include: bookingInclude,
    orderBy: { startsAt: 'asc' },
  });
  const past = await prisma.booking.findMany({
    where: { userId, id: { notIn: upcoming.map((booking) => booking.id) } },
    include: bookingInclude,
    orderBy: { startsAt: 'desc' },
    take: PAST_BOOKINGS_LIMIT,
  });
  return {
    upcoming: upcoming.map((booking) => toBookingView(booking, now)),
    past: past.map((booking) => toBookingView(booking, now)),
  };
}

/**
 * Cancels a booking (rules in checkCancellation). Cancelling twice is fine: an already-cancelled
 * booking comes back unchanged, so a retried request can't fail on its own earlier success.
 * Cancelling a paid (CONFIRMED) booking marks its payment REFUND_REQUIRED in the same
 * transaction. The refund itself is done from the Khalti merchant dashboard for now: Khalti's
 * refund API doesn't document its HTTP method, and we don't guess with real money.
 */
export async function cancelBooking(bookingId: string, userId: string, now = new Date()) {
  const booking = await getOwnedBookingOrThrow(bookingId, userId);
  if (booking.status === BookingStatus.CANCELLED) return toBookingView(booking, now);

  const check = checkCancellation(booking, now);
  if (!check.canCancel) {
    throw new AppError(409, check.reason, check.code);
  }

  // Conditional update ("compare and set"): only if the status is still what we just read.
  // Between our read and this write, the cron job may have expired the hold or a payment may have
  // confirmed it; then 0 rows change and we refuse instead of overwriting the newer state.
  const count = await prisma.$transaction(async (tx) => {
    const updated = await tx.booking.updateMany({
      where: { id: bookingId, status: booking.status },
      data: { status: BookingStatus.CANCELLED },
    });
    if (updated.count > 0 && booking.status === BookingStatus.CONFIRMED) {
      await tx.payment.updateMany({
        where: { bookingId, status: PaymentStatus.COMPLETED },
        data: { status: PaymentStatus.REFUND_REQUIRED },
      });
    }
    return updated.count;
  });
  if (count === 0) {
    throw new AppError(409, 'This booking just changed. Refresh and try again.', 'BOOKING_CHANGED');
  }
  const cancelled = await getMyBooking(bookingId, userId, now);
  emitSlotUpdated(booking.courtId, booking.startsAt);
  // A dropped hold is not the owner's business; a cancelled PAID booking is (and needs a refund).
  if (booking.status === BookingStatus.CONFIRMED) {
    emitVenueBookingEvent('booking:cancelled', toVenueBookingEvent(cancelled));
  }
  return cancelled;
}
