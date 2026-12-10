import { z } from 'zod';

/**
 * POST /api/bookings. The client names a slot (court + start instant) and nothing else: no end
 * time and no price. The server derives both from the court's schedule, so a tampered request
 * can't book a 3-hour "slot" or pay Rs. 1. Unknown keys such as `pricePaisa` are stripped by Zod.
 */
export const createBookingSchema = z.object({
  courtId: z.uuid('must be a valid court id'),
  // An ISO instant with an explicit offset ("…Z" or "+05:45"), exactly as GET …/slots returns it.
  startsAt: z.iso
    .datetime({ offset: true, message: 'must be an ISO date-time like 2026-12-14T12:15:00Z' })
    .transform((value) => new Date(value)),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;

export const bookingIdParamsSchema = z.object({
  id: z.uuid('must be a valid booking id'),
});

/**
 * POST /api/courts/:courtId/walk-ins. Like a player's booking, only the slot's start is sent;
 * end time and price come from the court's schedule. The customer has no account, so their name
 * and phone are stored on the booking itself.
 */
export const createWalkInSchema = z.object({
  startsAt: createBookingSchema.shape.startsAt,
  customerName: z.string().trim().min(2, 'must be at least 2 characters').max(80),
  // Same rule as a venue's phone: callers may give a landline (01…) or a mobile (9…).
  customerPhone: z
    .string()
    .trim()
    .regex(/^(0\d{8}|9\d{9})$/, 'must be a 9-digit landline (01…) or a 10-digit mobile (9…)'),
});

export type CreateWalkInInput = z.infer<typeof createWalkInSchema>;

export const courtIdForWalkInsParamsSchema = z.object({
  courtId: z.uuid('must be a valid court id'),
});
