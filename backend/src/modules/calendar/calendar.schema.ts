import { z } from 'zod';

/** A day view is 1 day; a week view is 7. Nothing longer: the response grows with days × courts. */
export const MAX_CALENDAR_DAYS = 7;

export const venueIdForCalendarParamsSchema = z.object({
  venueId: z.uuid('must be a valid venue id'),
});

// Any date, past or future: the calendar is also the owner's booking history.
export const venueCalendarQuerySchema = z.object({
  date: z.iso.date('must be a date like 2026-12-10'),
  // Query values arrive as strings; z.coerce turns "7" into 7 before the checks.
  days: z.coerce.number().int().min(1).max(MAX_CALENDAR_DAYS).default(1),
});

export type VenueCalendarQuery = z.infer<typeof venueCalendarQuerySchema>;
