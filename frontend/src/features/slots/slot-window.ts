import { addDays, getKathmanduToday } from '../../lib/kathmandu-date';

// Copy of the backend's BOOKING_WINDOW_DAYS (slots.service.ts): keep the two in sync.
export const BOOKING_WINDOW_DAYS = 14;

/** Today … today + 13, in Kathmandu. */
export function getBookableDates(now = new Date()): string[] {
  const today = getKathmanduToday(now);
  return Array.from({ length: BOOKING_WINDOW_DAYS }, (_, index) => addDays(today, index));
}
