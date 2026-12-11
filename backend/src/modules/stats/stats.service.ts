import { BookingStatus, Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';
import { getKathmanduDate, getKathmanduDayWindow, kathmanduWallClockSql } from '../../lib/time.js';
import { getOwnedVenueOrThrow } from '../venues/venues.service.js';
import {
  type DailyRow,
  fillDailySeries,
  fillHourlySeries,
  getTrailingDates,
  type HourlyRow,
  pickBusiestHours,
  sumDays,
  sumOpenMinutes,
  toOccupancyPercent,
} from './stats-calculation.js';

/** The longest window the stats cover (the revenue chart). Shorter windows are cut from it. */
export const STATS_WINDOW_DAYS = 30;
const BUSIEST_HOURS_COUNT = 3;

/**
 * Which bookings count, in SQL. Written out (not passed as parameters) because Postgres compares
 * a parameter as text, and text = booking_status is a type error; a literal is cast to the enum.
 *
 *   counted:  CONFIRMED, COMPLETED, NO_SHOW. The slot was taken, so it counts as booked time.
 *   revenue:  CONFIRMED and COMPLETED, plus NO_SHOW of ONLINE bookings: those were prepaid
 *             through Khalti and the money stays with the venue. A walk-in who didn't show up
 *             never paid (walk-ins pay at the desk), so it earns nothing.
 * Holds (PENDING) haven't paid; CANCELLED and EXPIRED never happened.
 */
export const COUNTED_SQL = Prisma.sql`b.status IN ('CONFIRMED', 'COMPLETED', 'NO_SHOW')`;
export const EARNS_REVENUE_SQL = Prisma.sql`(b.status IN ('CONFIRMED', 'COMPLETED') OR (b.status = 'NO_SHOW' AND b.source = 'ONLINE'))`;

/**
 * The owner's numbers for one venue. Every window is whole Kathmandu days by the slot's START
 * (when it's played, not when it was booked), ending with today, so "today" includes this
 * evening's confirmed bookings:
 *   today = today; last 7 days = today and the 6 days before; last 30 days likewise.
 *
 * Two GROUP BY queries do the counting in the database (only ~30 + 24 small rows come back, not
 * every booking): one per Kathmandu day, one per hour of day. Everything else is derived from those
 * rows by the pure functions in stats-calculation.ts.
 */
export async function getVenueStats(venueId: string, ownerId: string, now = new Date()) {
  await getOwnedVenueOrThrow(venueId, ownerId);

  const today = getKathmanduDate(now);
  const dates = getTrailingDates(today, STATS_WINDOW_DAYS);
  const from = getKathmanduDayWindow(dates[0]!).startsAt;
  const to = getKathmanduDayWindow(today).endsAt;
  const localStart = kathmanduWallClockSql(Prisma.raw('b.starts_at'));
  const inWindow = Prisma.sql`
    FROM bookings b
    JOIN courts c ON c.id = b.court_id
    WHERE c.venue_id = ${venueId}::uuid
      AND ${COUNTED_SQL}
      AND b.starts_at >= ${from}
      AND b.starts_at < ${to}`;

  // SUM and COUNT return bigint, which the driver hands back as BigInt; ::int keeps plain numbers
  // (a venue's 30-day revenue in paisa is far below int's 2.1 billion limit).
  const [dailyRows, hourlyRows, activeCourts, upcoming] = await Promise.all([
    prisma.$queryRaw<DailyRow[]>`
      SELECT to_char(${localStart}, 'YYYY-MM-DD') AS "date",
             COUNT(*)::int AS "bookings",
             COALESCE(SUM(CASE WHEN ${EARNS_REVENUE_SQL} THEN b.price_paisa ELSE 0 END), 0)::int
               AS "revenuePaisa",
             -- Occupancy is measured on active courts only, like the open time it's divided by.
             COALESCE(SUM(CASE WHEN c.is_active
                               THEN EXTRACT(EPOCH FROM (b.ends_at - b.starts_at)) / 60
                               ELSE 0 END), 0)::int AS "bookedMinutes"
      ${inWindow}
      GROUP BY 1`,
    prisma.$queryRaw<HourlyRow[]>`
      SELECT EXTRACT(HOUR FROM ${localStart})::int AS "hour", COUNT(*)::int AS "bookings"
      ${inWindow}
      GROUP BY 1`,
    prisma.court.findMany({
      where: { venueId, isActive: true },
      select: { operatingHours: true },
    }),
    prisma.booking.count({
      where: { court: { venueId }, status: BookingStatus.CONFIRMED, startsAt: { gt: now } },
    }),
  ]);

  const daily = fillDailySeries(dates, dailyRows);
  const hourly = fillHourlySeries(hourlyRows);
  const todayTotals = sumDays(daily.slice(-1));
  const last7 = sumDays(daily.slice(-7));
  const last30 = sumDays(daily);
  const bookedMinutes = daily.reduce((total, day) => total + day.bookedMinutes, 0);
  const openMinutes = sumOpenMinutes(activeCourts, dates);

  return {
    today,
    revenue: {
      todayPaisa: todayTotals.revenuePaisa,
      last7DaysPaisa: last7.revenuePaisa,
      last30DaysPaisa: last30.revenuePaisa,
    },
    bookings: {
      today: todayTotals.bookings,
      last7Days: last7.bookings,
      last30Days: last30.bookings,
      upcoming,
    },
    occupancy: {
      last30DaysPercent: toOccupancyPercent(bookedMinutes, openMinutes),
      bookedMinutes,
      openMinutes,
    },
    daily: daily.map(({ date, bookings, revenuePaisa }) => ({ date, bookings, revenuePaisa })),
    hourly,
    busiestHours: pickBusiestHours(hourly, BUSIEST_HOURS_COUNT),
  };
}
