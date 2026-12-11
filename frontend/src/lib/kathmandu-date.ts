// Calendar dates and slot times as players in Nepal read them, whatever timezone the browser is in.
// A visitor abroad (or a laptop set to UTC) must still see "6:00 PM" for a 6 PM Kathmandu slot.
// The backend's conversions live in backend/src/lib/time.ts; this file only displays.

export const KATHMANDU_TIME_ZONE = 'Asia/Kathmandu';
const KATHMANDU_UTC_OFFSET_MINUTES = 5 * 60 + 45; // no daylight saving, so a fixed offset is exact

/** Today's date in Kathmandu, "YYYY-MM-DD". */
export function getKathmanduToday(now = new Date()): string {
  const shifted = new Date(now.getTime() + KATHMANDU_UTC_OFFSET_MINUTES * 60_000);
  return shifted.toISOString().slice(0, 10);
}

/** "2026-12-31" + 1 → "2027-01-01". Pure calendar math. */
export function addDays(date: string, days: number): string {
  const shifted = new Date(`${date}T00:00:00Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

const timeFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: KATHMANDU_TIME_ZONE,
  hour: 'numeric',
  minute: '2-digit',
});

/** "2026-12-10T12:15:00.000Z" → "6:00 PM" (Kathmandu time). */
export function formatKathmanduTime(isoInstant: string): string {
  return timeFormatter.format(new Date(isoInstant));
}

// A date string has no timezone, so it is read and printed in UTC: the day never shifts.
const weekdayFormatter = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short' });
const dayMonthFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
});
const longDateFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

/** "2026-12-14" → { weekday: "Mon", dayMonth: "Dec 14" } for the date strip. */
export function formatDateChip(date: string): { weekday: string; dayMonth: string } {
  const instant = new Date(`${date}T00:00:00Z`);
  return { weekday: weekdayFormatter.format(instant), dayMonth: dayMonthFormatter.format(instant) };
}

/** "2026-12-14" → "Monday, December 14". */
export function formatLongDate(date: string): string {
  return longDateFormatter.format(new Date(`${date}T00:00:00Z`));
}

/** Two instants as one Kathmandu line: "Monday, December 14 · 6:00 PM – 7:00 PM". */
export function formatKathmanduTimeRange(startsAt: string, endsAt: string): string {
  const date = getKathmanduToday(new Date(startsAt)); // the Kathmandu calendar date of the start
  return `${formatLongDate(date)} · ${formatKathmanduTime(startsAt)} – ${formatKathmanduTime(endsAt)}`;
}

const dayWithYearFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: KATHMANDU_TIME_ZONE,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/** "2026-12-11T03:00:00.000Z" → "Dec 11, 2026" (the Kathmandu calendar day). */
export function formatKathmanduDay(isoInstant: string): string {
  return dayWithYearFormatter.format(new Date(isoInstant));
}
