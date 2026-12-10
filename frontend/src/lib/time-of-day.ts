// Times of day are minutes since midnight on the wire (17:00 = 1020), like in the database.
// The backend's timezone conversions live in backend/src/lib/time.ts; these are display helpers only.

export const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export const MINUTES_PER_DAY = 24 * 60;
const TIME_STEP_MINUTES = 30; // matches the backend's 30-minute grid

/** 1020 → "17:00"; 1440 → "24:00" (closing at midnight). */
export function formatMinuteOfDay(minuteOfDay: number): string {
  const hours = Math.floor(minuteOfDay / 60);
  const minutes = minuteOfDay % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** Every allowed time for a <select>: 00:00, 00:30, … 24:00. */
export const TIME_OPTIONS = Array.from(
  { length: MINUTES_PER_DAY / TIME_STEP_MINUTES + 1 },
  (_, index) => index * TIME_STEP_MINUTES,
);
