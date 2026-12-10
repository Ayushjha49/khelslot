import { z } from 'zod';

/** POST /api/payments/khalti/initiate. Only which booking: the amount comes from the booking. */
export const initiatePaymentSchema = z.object({
  bookingId: z.uuid('must be a valid booking id'),
});

/**
 * POST /api/payments/khalti/verify. Only the pidx from Khalti's redirect. The redirect's other
 * query params (status, amount…) are deliberately not accepted: the server asks Khalti itself.
 */
export const verifyPaymentSchema = z.object({
  pidx: z.string().trim().min(1, 'is required').max(100),
});

export type InitiatePaymentInput = z.infer<typeof initiatePaymentSchema>;
export type VerifyPaymentInput = z.infer<typeof verifyPaymentSchema>;
