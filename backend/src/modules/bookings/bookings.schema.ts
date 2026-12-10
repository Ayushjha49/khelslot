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
