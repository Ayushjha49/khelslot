/**
 * The ONE file that knows about Kathmandu time (docs/CONVENTIONS.md: all timezone logic lives in one helper).
 *
 * The database stores UTC instants. The business runs on Asia/Kathmandu, which is UTC+05:45
 * all year (no daylight saving since 1986), so a fixed offset is exact, with no timezone library needed.
 * Stage 5 extends this file for slot generation.
 */
export const KATHMANDU_UTC_OFFSET_MINUTES = 5 * 60 + 45;

const MS_PER_MINUTE = 60_000;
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

export const MINUTES_PER_DAY = 24 * 60;

/** 1020 → "17:00". For messages and display; storage stays in minutes since midnight. */
export function formatMinuteOfDay(minuteOfDay: number): string {
  const hours = Math.floor(minuteOfDay / 60);
  const minutes = minuteOfDay % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}
