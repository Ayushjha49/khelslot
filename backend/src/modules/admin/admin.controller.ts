import type { RequestHandler, Response } from 'express';

import type {
  AdminPaymentsQuery,
  AdminReviewsQuery,
  AdminUsersQuery,
  AdminVenuesQuery,
  RejectVenueInput,
  RemoveReviewInput,
} from './admin.schema.js';
import {
  approveVenue,
  deactivateUser,
  getPlatformStats,
  listAdminPayments,
  listAdminReviews,
  listAdminUsers,
  listAdminVenues,
  markPaymentRefunded,
  reactivateUser,
  rejectVenue,
  removeReview,
  restoreReview,
} from './admin.service.js';

// `validate({ params })` put the parsed params in res.locals (Express 5's req.params is read-only).
const param = (res: Response, name: string) => (res.locals.params as Record<string, string>)[name]!;

export const handleGetPlatformStats: RequestHandler = async (_req, res) => {
  const stats = await getPlatformStats();
  res.json({ success: true, data: { stats } });
};

export const handleListAdminVenues: RequestHandler = async (_req, res) => {
  const result = await listAdminVenues(res.locals.query as AdminVenuesQuery);
  res.json({ success: true, data: result });
};

export const handleApproveVenue: RequestHandler = async (_req, res) => {
  const venue = await approveVenue(param(res, 'venueId'));
  res.json({ success: true, data: { venue } });
};

export const handleRejectVenue: RequestHandler = async (req, res) => {
  const venue = await rejectVenue(param(res, 'venueId'), req.body as RejectVenueInput);
  res.json({ success: true, data: { venue } });
};

export const handleListAdminUsers: RequestHandler = async (_req, res) => {
  const result = await listAdminUsers(res.locals.query as AdminUsersQuery);
  res.json({ success: true, data: result });
};

export const handleDeactivateUser: RequestHandler = async (_req, res) => {
  const user = await deactivateUser(param(res, 'userId'));
  res.json({ success: true, data: { user } });
};

export const handleReactivateUser: RequestHandler = async (_req, res) => {
  const user = await reactivateUser(param(res, 'userId'));
  res.json({ success: true, data: { user } });
};

export const handleListAdminReviews: RequestHandler = async (_req, res) => {
  const result = await listAdminReviews(res.locals.query as AdminReviewsQuery);
  res.json({ success: true, data: result });
};

export const handleRemoveReview: RequestHandler = async (req, res) => {
  const review = await removeReview(param(res, 'reviewId'), req.body as RemoveReviewInput);
  res.json({ success: true, data: { review } });
};

export const handleRestoreReview: RequestHandler = async (_req, res) => {
  const review = await restoreReview(param(res, 'reviewId'));
  res.json({ success: true, data: { review } });
};

export const handleListAdminPayments: RequestHandler = async (_req, res) => {
  const result = await listAdminPayments(res.locals.query as AdminPaymentsQuery);
  res.json({ success: true, data: result });
};

export const handleMarkPaymentRefunded: RequestHandler = async (_req, res) => {
  const payment = await markPaymentRefunded(param(res, 'paymentId'));
  res.json({ success: true, data: { payment } });
};
