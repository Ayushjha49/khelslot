import { Router } from 'express';

import { blockDemoAccounts } from '../../middleware/block-demo-accounts.js';
import { writeRateLimit } from '../../middleware/rate-limit.js';
import { requireAuth } from '../../middleware/require-auth.js';
import { requireRole } from '../../middleware/require-role.js';
import { validate } from '../../middleware/validate.js';
import {
  handleCreateReview,
  handleListMyVenueReviews,
  handleListPublicVenueReviews,
  handleReplyToReview,
} from './reviews.controller.js';
import {
  createReviewSchema,
  listReviewsQuerySchema,
  replyToReviewSchema,
  reviewIdParamsSchema,
  venueIdForReviewsParamsSchema,
  venueSlugForReviewsParamsSchema,
} from './reviews.schema.js';

// Roles only; "your booking" / "your venue" is checked in the service.
const playerOnly = [requireAuth, requireRole('PLAYER')];
const ownerOnly = [requireAuth, requireRole('OWNER')];

/** Mounted at /api/reviews. */
export const reviewsRouter = Router();

reviewsRouter.post(
  '/',
  playerOnly,
  blockDemoAccounts,
  writeRateLimit,
  validate({ body: createReviewSchema }),
  handleCreateReview,
);
// PUT, not POST: there is one reply per review, and sending it again replaces it.
reviewsRouter.put(
  '/:reviewId/reply',
  ownerOnly,
  blockDemoAccounts,
  validate({ params: reviewIdParamsSchema, body: replyToReviewSchema }),
  handleReplyToReview,
);

/** Mounted at /api/venues/:slug/reviews (mergeParams). Public, like the venue page itself. */
export const venueReviewsRouter = Router({ mergeParams: true });

venueReviewsRouter.get(
  '/',
  validate({ params: venueSlugForReviewsParamsSchema, query: listReviewsQuerySchema }),
  handleListPublicVenueReviews,
);

/** Mounted at /api/me/venues/:venueId/reviews (mergeParams): the owner's inbox of reviews. */
export const myVenueReviewsRouter = Router({ mergeParams: true });

myVenueReviewsRouter.get(
  '/',
  ownerOnly,
  validate({ params: venueIdForReviewsParamsSchema, query: listReviewsQuerySchema }),
  handleListMyVenueReviews,
);
