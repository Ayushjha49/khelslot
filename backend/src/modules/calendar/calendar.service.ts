import { prisma } from '../../lib/prisma.js';
import { addDays, getKathmanduDayWindow } from '../../lib/time.js';
import { ownerBookingInclude, toOwnerBookingView } from '../bookings/owner-bookings.service.js';
import { generateSlots } from '../slots/slot-generation.js';
import { OCCUPYING_STATUSES } from '../slots/slots.service.js';
import { getOwnedVenueOrThrow } from '../venues/venues.service.js';
import type { VenueCalendarQuery } from './calendar.schema.js';

/**
 * The owner's calendar for one venue: `days` consecutive Kathmandu dates from `date`.
 *
 * Three layers, each sent separately so the page can draw them on top of each other:
 *   - courts[].days[].slots: the slot grid from the same pure engine the public uses (prices and
 *     PAST/BOOKED/HELD/BLOCKED/AVAILABLE), so the owner and the players see the same truth;
 *   - bookings: who booked what, with the actions the owner may take on each;
 *   - blocks: the owner's closures, with their reasons (never sent publicly).
 *
 * Loaded with 3 queries for the whole range (not one per court per day), then the slot grid is
 * computed in memory: generateSlots() filters by overlap itself.
 */
export async function getVenueCalendar(
  venueId: string,
  ownerId: string,
  query: VenueCalendarQuery,
  now = new Date(),
) {
  const venue = await getOwnedVenueOrThrow(venueId, ownerId);
  const dates = Array.from({ length: query.days }, (_, index) => addDays(query.date, index));
  const range = {
    startsAt: getKathmanduDayWindow(dates[0]!).startsAt,
    endsAt: getKathmanduDayWindow(dates.at(-1)!).endsAt,
  };
  const overlapsRange = { startsAt: { lt: range.endsAt }, endsAt: { gt: range.startsAt } };

  const [courts, bookings, blocks] = await Promise.all([
    prisma.court.findMany({
      where: { venueId },
      orderBy: { name: 'asc' },
      include: { operatingHours: true, pricingRules: true },
    }),
    prisma.booking.findMany({
      where: { court: { venueId }, status: { in: OCCUPYING_STATUSES }, ...overlapsRange },
      include: ownerBookingInclude,
      orderBy: { startsAt: 'asc' },
    }),
    prisma.block.findMany({
      where: { court: { venueId }, ...overlapsRange },
      select: { id: true, courtId: true, startsAt: true, endsAt: true, reason: true },
      orderBy: { startsAt: 'asc' },
    }),
  ]);

  return {
    venue: { id: venue.id, name: venue.name },
    dates,
    courts: courts.map((court) => {
      const courtBookings = bookings.filter((booking) => booking.courtId === court.id);
      const courtBlocks = blocks.filter((block) => block.courtId === court.id);
      return {
        id: court.id,
        name: court.name,
        isActive: court.isActive,
        slotDurationMinutes: court.slotDurationMinutes,
        days: dates.map((date) => ({
          date,
          slots: generateSlots({
            date,
            slotDurationMinutes: court.slotDurationMinutes,
            operatingHours: court.operatingHours,
            pricingRules: court.pricingRules,
            bookings: courtBookings,
            blocks: courtBlocks,
            now,
          }),
        })),
      };
    }),
    // A hold that lapsed but isn't stored EXPIRED yet occupies nothing: leave it out.
    bookings: bookings
      .map((booking) => toOwnerBookingView(booking, now))
      .filter((booking) => booking.status !== 'EXPIRED'),
    blocks,
  };
}
