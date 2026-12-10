import { BookingStatus, VenueStatus } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { prisma } from '../../lib/prisma.js';
import { addDays, getKathmanduDate, getKathmanduDayWindow } from '../../lib/time.js';
import { generateSlots, type SlotGenerationInput } from './slot-generation.js';

/** Players can look (and later book) from today up to 13 days ahead: 14 days in total. */
export const BOOKING_WINDOW_DAYS = 14;

/**
 * Owners plan further ahead than players (a weekly team calling in for next month, a tournament):
 * walk-ins and blocks can go up to this many days ahead, today included.
 */
export const OWNER_SCHEDULING_WINDOW_DAYS = 90;

/** Throws unless `date` is between today and the last day of a window of `windowDays`. */
export function assertDateInWindow(date: string, windowDays: number, now: Date): void {
  const today = getKathmanduDate(now);
  const lastDate = addDays(today, windowDays - 1);
  // "YYYY-MM-DD" strings sort like dates, so plain string comparison is correct here.
  if (date < today || date > lastDate) {
    throw new AppError(400, `Pick a date from ${today} to ${lastDate}`, 'DATE_OUT_OF_RANGE');
  }
}

// Statuses that can occupy a slot. CANCELLED and EXPIRED never do, so they aren't even loaded.
// NO_SHOW is listed too: the slot was reserved, even if nobody came (it's always in the past).
export const OCCUPYING_STATUSES = [
  BookingStatus.PENDING,
  BookingStatus.CONFIRMED,
  BookingStatus.COMPLETED,
  BookingStatus.NO_SHOW,
];

/**
 * The slots of one court on one Kathmandu date, for the public. Loads the data, then hands it to
 * the pure generateSlots(). `now` is a parameter so tests can pin the clock.
 */
export async function getCourtSlots(courtId: string, date: string, now = new Date()) {
  assertDateInWindow(date, BOOKING_WINDOW_DAYS, now);

  // Same visibility rule as the public venue pages: an inactive court, or a venue that isn't
  // approved and active, doesn't exist for the public (404, not 403).
  const court = await prisma.court.findFirst({
    where: {
      id: courtId,
      isActive: true,
      venue: { status: VenueStatus.APPROVED, isActive: true },
    },
    select: {
      id: true,
      name: true,
      slotDurationMinutes: true,
      operatingHours: true,
      pricingRules: true,
    },
  });
  if (!court) {
    throw new AppError(404, 'Court not found', 'NOT_FOUND');
  }

  const slots = await generateCourtDaySlots(court, date, now);
  return {
    court: { id: court.id, name: court.name, slotDurationMinutes: court.slotDurationMinutes },
    date,
    // Who booked, or why a block exists, is never sent: the public only needs the status.
    slots,
  };
}

/** What the slot engine needs to know about a court: its grid, hours and prices. */
export type ScheduledCourt = { id: string } & Pick<
  SlotGenerationInput,
  'slotDurationMinutes' | 'operatingHours' | 'pricingRules'
>;

/**
 * One court's slots on one Kathmandu date, with its bookings and blocks laid on top. No visibility
 * or date-window rules here: the public slot API and the owner's walk-in flow each apply their own
 * before calling this.
 */
export async function generateCourtDaySlots(court: ScheduledCourt, date: string, now: Date) {
  // Anything overlapping the day, using the same overlap rule as the engine (start < dayEnd AND
  // end > dayStart), so a booking that crosses midnight is still found.
  const day = getKathmanduDayWindow(date);
  const overlapsDay = { startsAt: { lt: day.endsAt }, endsAt: { gt: day.startsAt } };
  const [bookings, blocks] = await Promise.all([
    prisma.booking.findMany({
      where: { courtId: court.id, status: { in: OCCUPYING_STATUSES }, ...overlapsDay },
      select: { startsAt: true, endsAt: true, status: true, holdExpiresAt: true },
    }),
    prisma.block.findMany({
      where: { courtId: court.id, ...overlapsDay },
      select: { startsAt: true, endsAt: true },
    }),
  ]);

  return generateSlots({
    date,
    slotDurationMinutes: court.slotDurationMinutes,
    operatingHours: court.operatingHours,
    pricingRules: court.pricingRules,
    bookings,
    blocks,
    now,
  });
}
