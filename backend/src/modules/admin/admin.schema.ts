import { z } from 'zod';

import { PaymentStatus, Role, VenueStatus } from '../../generated/prisma/client.js';
import { optionalQueryValue, paginationQuerySchema } from '../../lib/query-schemas.js';

export const DEFAULT_ADMIN_PAGE_SIZE = 20;
const MAX_ADMIN_PAGE_SIZE = 50;
const adminPagination = paginationQuerySchema(DEFAULT_ADMIN_PAGE_SIZE, MAX_ADMIN_PAGE_SIZE);
const searchQuery = optionalQueryValue(z.string().trim().max(100));

// A reason is required for every negative decision: the owner (or a later admin) must be able to
// see why. Short limits keep them to a sentence or two.
const reasonSchema = (min: number) =>
  z
    .string()
    .trim()
    .min(min, `must be at least ${min} characters`)
    .max(500, 'must be at most 500 characters');

// ─── Venues ──────────────────────────────────────────────────────────────────

export const adminVenuesQuerySchema = adminPagination.extend({
  // No status = every venue. The admin page opens on PENDING_APPROVAL (the queue).
  status: optionalQueryValue(z.enum(VenueStatus)),
  search: searchQuery,
});
export type AdminVenuesQuery = z.infer<typeof adminVenuesQuerySchema>;

export const rejectVenueSchema = z.object({ reason: reasonSchema(10) });
export type RejectVenueInput = z.infer<typeof rejectVenueSchema>;

export const adminVenueIdParamsSchema = z.object({ venueId: z.uuid('must be a valid venue id') });

// ─── Users ───────────────────────────────────────────────────────────────────

export const ADMIN_USER_STATES = ['active', 'deactivated'] as const;

export const adminUsersQuerySchema = adminPagination.extend({
  role: optionalQueryValue(z.enum(Role)),
  state: optionalQueryValue(z.enum(ADMIN_USER_STATES)),
  search: searchQuery,
});
export type AdminUsersQuery = z.infer<typeof adminUsersQuerySchema>;

export const adminUserIdParamsSchema = z.object({ userId: z.uuid('must be a valid user id') });

// ─── Reviews ─────────────────────────────────────────────────────────────────

export const ADMIN_REVIEW_STATES = ['visible', 'removed', 'all'] as const;

export const adminReviewsQuerySchema = adminPagination.extend({
  state: optionalQueryValue(z.enum(ADMIN_REVIEW_STATES)).transform((state) => state ?? 'visible'),
  // Newest first by default; "lowest" puts 1-star reviews (where abuse usually is) on top.
  sort: optionalQueryValue(z.enum(['newest', 'lowest'])).transform((sort) => sort ?? 'newest'),
});
export type AdminReviewsQuery = z.infer<typeof adminReviewsQuerySchema>;

export const removeReviewSchema = z.object({ reason: reasonSchema(5) });
export type RemoveReviewInput = z.infer<typeof removeReviewSchema>;

export const adminReviewIdParamsSchema = z.object({
  reviewId: z.uuid('must be a valid review id'),
});

// ─── Payments (refunds) ──────────────────────────────────────────────────────

export const adminPaymentsQuerySchema = adminPagination.extend({
  // The page exists for refunds, so it opens on the ones still owed.
  status: optionalQueryValue(z.enum(PaymentStatus)).transform(
    (status) => status ?? PaymentStatus.REFUND_REQUIRED,
  ),
});
export type AdminPaymentsQuery = z.infer<typeof adminPaymentsQuerySchema>;

export const adminPaymentIdParamsSchema = z.object({
  paymentId: z.uuid('must be a valid payment id'),
});
