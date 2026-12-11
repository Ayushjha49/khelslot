import type { RequestHandler } from 'express';

import { getAuthUser } from '../../middleware/require-auth.js';
import type { CreateReviewInput, ListReviewsQuery, ReplyToReviewInput } from './reviews.schema.js';
import {
  createReview,
  listMyVenueReviews,
  listPublicVenueReviews,
  replyToReview,
} from './reviews.service.js';

export const handleCreateReview: RequestHandler = async (req, res) => {
  const review = await createReview(getAuthUser(req).id, req.body as CreateReviewInput);
  res.status(201).json({ success: true, data: { review } });
};

export const handleReplyToReview: RequestHandler = async (req, res) => {
  const { reviewId } = res.locals.params as { reviewId: string };
  const review = await replyToReview(reviewId, getAuthUser(req).id, req.body as ReplyToReviewInput);
  res.json({ success: true, data: { review } });
};

export const handleListPublicVenueReviews: RequestHandler = async (_req, res) => {
  const { slug } = res.locals.params as { slug: string };
  const result = await listPublicVenueReviews(slug, res.locals.query as ListReviewsQuery);
  res.json({ success: true, data: result });
};

export const handleListMyVenueReviews: RequestHandler = async (req, res) => {
  const { venueId } = res.locals.params as { venueId: string };
  const result = await listMyVenueReviews(
    venueId,
    getAuthUser(req).id,
    res.locals.query as ListReviewsQuery,
  );
  res.json({ success: true, data: result });
};
