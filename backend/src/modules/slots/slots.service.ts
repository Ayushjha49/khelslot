import { BookingStatus, VenueStatus } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { prisma } from '../../lib/prisma.js';
import { addDays, getKathmanduDate, getKathmanduDayWindow } from '../../lib/time.js';
import { generateSlots } from './slot-generation.js';

/** Players can look (and later book) from today up to 13 days ahead: 14 days in total. */
export const BOOKING_WINDOW_DAYS = 14;

// Statuses that can occupy a slot. CANCELLED and EXPIRED never do, so they aren't even loaded.
const OCCUPYING_STATUSES = [
  BookingStatus.PENDING,
  BookingStatus.CONFIRMED,
  BookingStatus.COMPLETED,
];

/**
 * The slots of one court on one Kathmandu date, for the public. Loads the data, then hands it to
 * the pure generateSlots(). `now` is a parameter so tests can pin the clock.
 */
export async function getCourtSlots(courtId: string, date: string, now = new Date()) {
  const today = getKathmanduDate(now);
  const lastDate = addDays(today, BOOKING_WINDOW_DAYS - 1);
  // "YYYY-MM-DD" strings sort like dates, so plain string comparison is correct here.
  if (date < today || date > lastDate) {
    throw new AppError(400, `Pick a date from ${today} to ${lastDate}`, 'DATE_OUT_OF_RANGE');
  }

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

  // Anything overlapping the day, using the same overlap rule as the engine (start < dayEnd AND
  // end > dayStart), so a booking that crosses midnight is still found.
  const day = getKathmanduDayWindow(date);
  const overlapsDay = { startsAt: { lt: day.endsAt }, endsAt: { gt: day.startsAt } };
  const [bookings, blocks] = await Promise.all([
    prisma.booking.findMany({
      where: { courtId, status: { in: OCCUPYING_STATUSES }, ...overlapsDay },
      select: { startsAt: true, endsAt: true, status: true, holdExpiresAt: true },
    }),
    prisma.block.findMany({
      where: { courtId, ...overlapsDay },
      select: { startsAt: true, endsAt: true },
    }),
  ]);

  const slots = generateSlots({
    date,
    slotDurationMinutes: court.slotDurationMinutes,
    operatingHours: court.operatingHours,
    pricingRules: court.pricingRules,
    bookings,
    blocks,
    now,
  });

  return {
    court: { id: court.id, name: court.name, slotDurationMinutes: court.slotDurationMinutes },
    date,
    // Who booked, or why a block exists, is never sent: the public only needs the status.
    slots,
  };
}
