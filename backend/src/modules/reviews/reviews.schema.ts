import { z } from 'zod';

export const MIN_RATING = 1;
export const MAX_RATING = 5;
const MAX_COMMENT_LENGTH = 1000;
const MAX_REPLY_LENGTH = 1000;
export const DEFAULT_REVIEWS_PAGE_SIZE = 10;
const MAX_REVIEWS_PAGE_SIZE = 50;

/** POST /api/reviews. One review per booking; the booking proves the player played there. */
export const createReviewSchema = z.object({
  bookingId: z.uuid('must be a valid booking id'),
  rating: z
    .number()
    .int('must be a whole number')
    .min(MIN_RATING, `must be at least ${MIN_RATING}`)
    .max(MAX_RATING, `must be at most ${MAX_RATING}`),
  // Optional: a star rating alone is still useful. "" is stored as null, not as an empty string.
  comment: z
    .string()
    .trim()
    .max(MAX_COMMENT_LENGTH, `must be at most ${MAX_COMMENT_LENGTH} characters`)
    .optional()
    .transform((comment) => comment || null),
});

export type CreateReviewInput = z.infer<typeof createReviewSchema>;

/** PUT /api/reviews/:reviewId/reply. Replying again replaces the earlier reply. */
export const replyToReviewSchema = z.object({
  reply: z
    .string()
    .trim()
    .min(1, 'must not be empty')
    .max(MAX_REPLY_LENGTH, `must be at most ${MAX_REPLY_LENGTH} characters`),
});

export type ReplyToReviewInput = z.infer<typeof replyToReviewSchema>;

export const reviewIdParamsSchema = z.object({
  reviewId: z.uuid('must be a valid review id'),
});

export const venueSlugForReviewsParamsSchema = z.object({
  slug: z
    .string()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'must be a venue slug like "kalanki-futsal"')
    .max(120),
});

export const venueIdForReviewsParamsSchema = z.object({
  venueId: z.uuid('must be a valid venue id'),
});

// Query strings are text: coerce, and treat a missing value as the default.
export const listReviewsQuerySchema = z.object({
  page: z.coerce.number().int().min(1, 'must be 1 or more').default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_REVIEWS_PAGE_SIZE, `must be at most ${MAX_REVIEWS_PAGE_SIZE}`)
    .default(DEFAULT_REVIEWS_PAGE_SIZE),
});

export type ListReviewsQuery = z.infer<typeof listReviewsQuerySchema>;
