import { Prisma } from '../generated/prisma/client.js';

/**
 * The ONE file that knows about Kathmandu time (docs/CONVENTIONS.md: all timezone logic lives in one helper).
 *
 * The database stores UTC instants. The business runs on Asia/Kathmandu, which is UTC+05:45
 * all year (no daylight saving since 1986), so a fixed offset is exact, with no timezone library needed.
 *
 * Why +05:45 matters: a quarter-hour offset breaks every shortcut. "18:00 in Kathmandu" is 12:15 UTC,
 * so code that rounds to whole hours, or that runs on a server in UTC and calls `new Date().getDate()`,
 * gets the wrong day between 00:00 and 05:45 Kathmandu time and the wrong slot times all day.
 */

/** IANA name, for libraries that take one (node-cron's `timezone`). Same fixed +05:45 offset. */
export const KATHMANDU_TIMEZONE = 'Asia/Kathmandu';

export const KATHMANDU_UTC_OFFSET_MINUTES = 5 * 60 + 45;

const MS_PER_MINUTE = 60_000;
export const MINUTES_PER_DAY = 24 * 60;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function parseDateAsUtcMidnight(date: string): number {
  const timestamp = Date.parse(`${date}T00:00:00Z`);
  if (!DATE_PATTERN.test(date) || Number.isNaN(timestamp)) {
    throw new Error(`Invalid date "${date}", expected YYYY-MM-DD`);
  }
  return timestamp;
}

/** The calendar date ("YYYY-MM-DD") it is in Kathmandu at the given instant. */
export function getKathmanduDate(instant: Date): string {
  const shifted = new Date(instant.getTime() + KATHMANDU_UTC_OFFSET_MINUTES * MS_PER_MINUTE);
  return shifted.toISOString().slice(0, 10);
}

/** Adds whole days to a "YYYY-MM-DD" date. Pure calendar math, no timezone involved. */
export function addDays(date: string, days: number): string {
  const shifted = new Date(parseDateAsUtcMidnight(date));
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

/**
 * Converts a Kathmandu wall-clock time to the UTC instant we store.
 * Example: ("2026-12-10", 1080 = 18:00) → 2026-12-10T12:15:00.000Z
 */
export function kathmanduDateTimeToUtc(date: string, minuteOfDay: number): Date {
  const utcMidnight = parseDateAsUtcMidnight(date);
  return new Date(utcMidnight + (minuteOfDay - KATHMANDU_UTC_OFFSET_MINUTES) * MS_PER_MINUTE);
}

/** 1020 → "17:00". For messages and display; storage stays in minutes since midnight. */
export function formatMinuteOfDay(minuteOfDay: number): string {
  const hours = Math.floor(minuteOfDay / 60);
  const minutes = minuteOfDay % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/**
 * Weekday of a calendar date: 0 = Sunday … 6 = Saturday (same numbering as OperatingHours.dayOfWeek).
 * A date has one weekday everywhere, so reading it at UTC midnight is safe.
 */
export function getDayOfWeek(date: string): number {
  return new Date(parseDateAsUtcMidnight(date)).getUTCDay();
}

/**
 * The UTC window covering one whole Kathmandu day: [00:00, 24:00) local time.
 * Example: "2026-12-10" → 2026-12-09T18:15:00Z … 2026-12-10T18:15:00Z.
 * Used to fetch "the bookings and blocks of that day" from the DB.
 */
export function getKathmanduDayWindow(date: string): { startsAt: Date; endsAt: Date } {
  return {
    startsAt: kathmanduDateTimeToUtc(date, 0),
    endsAt: kathmanduDateTimeToUtc(date, MINUTES_PER_DAY),
  };
}

/** Minutes since Kathmandu midnight at the given instant: 12:15 UTC → 1080 (18:00). */
export function getKathmanduMinuteOfDay(instant: Date): number {
  const midnight = kathmanduDateTimeToUtc(getKathmanduDate(instant), 0);
  return Math.floor((instant.getTime() - midnight.getTime()) / MS_PER_MINUTE);
}

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * An instant as Kathmandu people read it, for emails: 2026-12-12T12:15:00Z → "Sat 12 Dec 2026, 18:00".
 * Hand-built rather than `toLocaleString`, so the output never depends on the server's ICU data.
 */
export function formatKathmanduDateTime(instant: Date): string {
  const date = getKathmanduDate(instant);
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const weekday = WEEKDAY_NAMES[getDayOfWeek(date)];
  const time = formatMinuteOfDay(getKathmanduMinuteOfDay(instant));
  return `${weekday} ${day} ${MONTH_NAMES[month - 1]} ${year}, ${time}`;
}

/**
 * SQL that reads a `timestamptz` column as Kathmandu wall-clock time (a `timestamp` without zone),
 * for aggregation queries that group by Kathmandu day or hour.
 * `AT TIME ZONE 'UTC'` first gives the UTC wall clock, whatever the DB session's TimeZone setting
 * is; adding the fixed offset then gives Kathmandu's. Usage: kathmanduWallClockSql(Prisma.raw('b.starts_at')).
 */
export function kathmanduWallClockSql(column: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`((${column} AT TIME ZONE 'UTC') + make_interval(mins => ${KATHMANDU_UTC_OFFSET_MINUTES}::int))`;
}
