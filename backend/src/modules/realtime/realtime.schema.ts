import { z } from 'zod';

export const courtRoomSchema = z.object({
  courtId: z.uuid('must be a valid court id'),
  date: z.iso.date('must be a date like 2026-12-10'),
});

export const venueRoomSchema = z.object({
  venueId: z.uuid('must be a valid venue id'),
});

export type CourtRoomInput = z.infer<typeof courtRoomSchema>;
export type VenueRoomInput = z.infer<typeof venueRoomSchema>;
