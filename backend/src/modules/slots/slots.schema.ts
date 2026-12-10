import { z } from 'zod';

export const courtSlotsParamsSchema = z.object({
  courtId: z.uuid('must be a valid court id'),
});

// z.iso.date() checks the format AND the calendar (no 2026-02-30). Whether the date is in the
// bookable window depends on today's date, so that check lives in the service.
export const courtSlotsQuerySchema = z.object({
  date: z.iso.date('must be a date like 2026-12-10'),
});

export type CourtSlotsQuery = z.infer<typeof courtSlotsQuerySchema>;
