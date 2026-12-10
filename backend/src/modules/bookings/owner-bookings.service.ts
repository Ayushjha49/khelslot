import { BookingSource, BookingStatus, type Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { prisma } from '../../lib/prisma.js';
import { isExclusionConstraintError } from '../../lib/prisma-errors.js';
import { emitSlotUpdated } from '../../lib/socket.js';
import { getKathmanduDate } from '../../lib/time.js';
import { getOwnedCourtOrThrow } from '../courts/courts.service.js';
import {
  assertDateInWindow,
  generateCourtDaySlots,
  OWNER_SCHEDULING_WINDOW_DAYS,
} from '../slots/slots.service.js';
import {
  type AttendanceStatus,
  checkAttendanceMarking,
  checkWalkInCancellation,
  getEffectiveStatus,
} from './booking-status.js';
import type { CreateWalkInInput } from './bookings.schema.js';
import {
  assertNotBlocked,
  expireLapsedHolds,
  lockCourt,
  NO_OVERLAP_CONSTRAINT,
  slotTakenError,
} from './slot-guards.js';

/**
 * The venue owner's side of bookings: walk-ins they type in, attendance marks, and cancelling a
 * walk-in. The player's side (holds, Khalti, cancelling) lives in bookings.service.ts.
 */

export const ownerBookingInclude = {
  court: { select: { id: true, name: true, venue: { select: { id: true, ownerId: true } } } },
  // The player's contact details: the venue needs to reach the team (rain, a late change).
  user: { select: { name: true, phone: true } },
  payments: { select: { status: true }, orderBy: { createdAt: 'desc' }, take: 1 },
} satisfies Prisma.BookingInclude;

type OwnerBooking = Prisma.BookingGetPayload<{ include: typeof ownerBookingInclude }>;

/**
 * The owner's view of a booking: who it's for, the status right now, and which buttons the
 * calendar may show. As with the player's `canCancel`, the UI never re-implements the rules.
 */
export function toOwnerBookingView(booking: OwnerBooking, now: Date) {
  const customer =
    booking.source === BookingSource.WALK_IN
      ? { name: booking.customerName ?? '', phone: booking.customerPhone ?? '' }
      : booking.user;
  return {
    id: booking.id,
    courtId: booking.courtId,
    courtName: booking.court.name,
    startsAt: booking.startsAt,
    endsAt: booking.endsAt,
    pricePaisa: booking.pricePaisa,
    status: getEffectiveStatus(booking, now),
    source: booking.source,
    customer,
    paymentStatus: booking.payments[0]?.status ?? null,
    canComplete: checkAttendanceMarking(booking, BookingStatus.COMPLETED, now).isAllowed,
    canMarkNoShow: checkAttendanceMarking(booking, BookingStatus.NO_SHOW, now).isAllowed,
    canCancel: checkWalkInCancellation(booking, now).isAllowed,
  };
}

export type OwnerBookingView = ReturnType<typeof toOwnerBookingView>;

/** Ownership for an owner's action on a booking: 404 if missing, 403 if it's at someone else's venue. */
export async function getVenueBookingOrThrow(bookingId: string, ownerId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: ownerBookingInclude,
  });
  if (!booking) {
    throw new AppError(404, 'Booking not found', 'NOT_FOUND');
  }
  if (booking.court.venue.ownerId !== ownerId) {
    throw new AppError(403, 'This booking is not at one of your venues', 'FORBIDDEN');
  }
  return booking;
}

async function getOwnerBookingView(bookingId: string, now: Date): Promise<OwnerBookingView> {
  const booking = await prisma.booking.findUniqueOrThrow({
    where: { id: bookingId },
    include: ownerBookingInclude,
  });
  return toOwnerBookingView(booking, now);
}

/**
 * A booking the owner takes at the desk or on the phone. It goes straight to CONFIRMED (the
 * customer pays at the venue) and passes the SAME guards as an online hold: the slot engine for a
 * clear message, the court lock, the block check, and finally the exclusion constraint. So a
 * walk-in on a taken slot gets the same 409 SLOT_TAKEN a player would.
 *
 * Differences from a player's hold, on purpose:
 *   - the venue only needs to be ACTIVE, not approved: approval is about being listed publicly,
 *     and an owner may take phone bookings while the admin review is pending;
 *   - the window is OWNER_SCHEDULING_WINDOW_DAYS ahead instead of 14.
 */
export async function createWalkInBooking(
  courtId: string,
  ownerId: string,
  input: CreateWalkInInput,
  now = new Date(),
): Promise<OwnerBookingView> {
  await getOwnedCourtOrThrow(courtId, ownerId);
  const court = await prisma.court.findUniqueOrThrow({
    where: { id: courtId },
    include: { operatingHours: true, pricingRules: true, venue: { select: { isActive: true } } },
  });
  if (!court.isActive || !court.venue.isActive) {
    throw new AppError(
      409,
      `This ${court.isActive ? 'venue' : 'court'} is inactive. Reactivate it to take bookings.`,
      'COURT_INACTIVE',
    );
  }

  const date = getKathmanduDate(input.startsAt);
  assertDateInWindow(date, OWNER_SCHEDULING_WINDOW_DAYS, now);
  const slots = await generateCourtDaySlots(court, date, now);
  const slot = slots.find((candidate) => candidate.startsAt.getTime() === input.startsAt.getTime());
  if (!slot) {
    throw new AppError(400, 'This court has no slot starting at that time', 'INVALID_SLOT');
  }
  if (slot.status === 'PAST') {
    throw new AppError(400, 'This slot has already started', 'SLOT_IN_PAST');
  }
  if (slot.status === 'BLOCKED') {
    throw new AppError(409, 'This slot is blocked. Remove the block first.', 'SLOT_UNAVAILABLE');
  }
  if (slot.status === 'BOOKED' || slot.status === 'HELD') throw slotTakenError();

  let bookingId: string;
  try {
    bookingId = await prisma.$transaction(async (tx) => {
      await lockCourt(tx, courtId);
      await assertNotBlocked(tx, courtId, slot);
      await expireLapsedHolds(tx, courtId, slot, now);
      const booking = await tx.booking.create({
        data: {
          courtId,
          userId: null,
          source: BookingSource.WALK_IN,
          status: BookingStatus.CONFIRMED,
          startsAt: slot.startsAt,
          endsAt: slot.endsAt,
          pricePaisa: slot.pricePaisa,
          customerName: input.customerName,
          customerPhone: input.customerPhone,
        },
        select: { id: true },
      });
      return booking.id;
    });
  } catch (error) {
    if (isExclusionConstraintError(error, NO_OVERLAP_CONSTRAINT)) throw slotTakenError();
    throw error;
  }
  emitSlotUpdated(courtId, slot.startsAt);
  return getOwnerBookingView(bookingId, now);
}

/**
 * Marks a confirmed booking played (COMPLETED) or NO_SHOW once it has started. Marking the same
 * thing twice returns the booking unchanged, so a retried request can't fail on its own success.
 * The slot is already in the past, so nobody watching the grid needs an event.
 */
export async function markAttendance(
  bookingId: string,
  ownerId: string,
  to: AttendanceStatus,
  now = new Date(),
): Promise<OwnerBookingView> {
  const booking = await getVenueBookingOrThrow(bookingId, ownerId);
  if (booking.status === to) return toOwnerBookingView(booking, now);

  const check = checkAttendanceMarking(booking, to, now);
  if (!check.isAllowed) {
    throw new AppError(409, check.reason, check.code);
  }
  // Compare and set, as in cancelBooking: only if it's still CONFIRMED (a player may have cancelled
  // it, or another tab marked it, between our read and this write).
  const updated = await prisma.booking.updateMany({
    where: { id: bookingId, status: BookingStatus.CONFIRMED },
    data: { status: to },
  });
  if (updated.count === 0) {
    throw new AppError(409, 'This booking just changed. Refresh and try again.', 'BOOKING_CHANGED');
  }
  return getOwnerBookingView(bookingId, now);
}

/** Cancels a walk-in (rules in checkWalkInCancellation) and frees the slot for everyone. */
export async function cancelWalkInBooking(
  bookingId: string,
  ownerId: string,
  now = new Date(),
): Promise<OwnerBookingView> {
  const booking = await getVenueBookingOrThrow(bookingId, ownerId);
  if (booking.status === BookingStatus.CANCELLED) return toOwnerBookingView(booking, now);

  const check = checkWalkInCancellation(booking, now);
  if (!check.isAllowed) {
    throw new AppError(409, check.reason, check.code);
  }
  const updated = await prisma.booking.updateMany({
    where: { id: bookingId, status: BookingStatus.CONFIRMED },
    data: { status: BookingStatus.CANCELLED },
  });
  if (updated.count === 0) {
    throw new AppError(409, 'This booking just changed. Refresh and try again.', 'BOOKING_CHANGED');
  }
  emitSlotUpdated(booking.courtId, booking.startsAt);
  return getOwnerBookingView(bookingId, now);
}
