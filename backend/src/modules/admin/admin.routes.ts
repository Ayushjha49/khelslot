import { Router } from 'express';

import { requireAuth } from '../../middleware/require-auth.js';
import { requireRole } from '../../middleware/require-role.js';
import { validate } from '../../middleware/validate.js';
import {
  handleApproveVenue,
  handleDeactivateUser,
  handleGetPlatformStats,
  handleListAdminPayments,
  handleListAdminReviews,
  handleListAdminUsers,
  handleListAdminVenues,
  handleMarkPaymentRefunded,
  handleReactivateUser,
  handleRejectVenue,
  handleRemoveReview,
  handleRestoreReview,
} from './admin.controller.js';
import {
  adminPaymentIdParamsSchema,
  adminPaymentsQuerySchema,
  adminReviewIdParamsSchema,
  adminReviewsQuerySchema,
  adminUserIdParamsSchema,
  adminUsersQuerySchema,
  adminVenueIdParamsSchema,
  adminVenuesQuerySchema,
  rejectVenueSchema,
  removeReviewSchema,
} from './admin.schema.js';

/**
 * Mounted at /api/admin. One guard for the whole router: every route below is ADMIN-only.
 * Decisions are actions on a sub-path (docs/CONVENTIONS.md), not PATCHes of a status field: each
 * one has its own rules (allowed from which states, a reason, an email), which a generic
 * "PATCH { status }" would hide.
 */
export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('ADMIN'));

adminRouter.get('/stats', handleGetPlatformStats);

adminRouter.get('/venues', validate({ query: adminVenuesQuerySchema }), handleListAdminVenues);
adminRouter.post(
  '/venues/:venueId/approve',
  validate({ params: adminVenueIdParamsSchema }),
  handleApproveVenue,
);
adminRouter.post(
  '/venues/:venueId/reject',
  validate({ params: adminVenueIdParamsSchema, body: rejectVenueSchema }),
  handleRejectVenue,
);

adminRouter.get('/users', validate({ query: adminUsersQuerySchema }), handleListAdminUsers);
adminRouter.post(
  '/users/:userId/deactivate',
  validate({ params: adminUserIdParamsSchema }),
  handleDeactivateUser,
);
adminRouter.post(
  '/users/:userId/reactivate',
  validate({ params: adminUserIdParamsSchema }),
  handleReactivateUser,
);

adminRouter.get('/reviews', validate({ query: adminReviewsQuerySchema }), handleListAdminReviews);
// "Remove" (hide, with a reason), not DELETE: the row stays, and the action can be undone.
adminRouter.post(
  '/reviews/:reviewId/remove',
  validate({ params: adminReviewIdParamsSchema, body: removeReviewSchema }),
  handleRemoveReview,
);
adminRouter.post(
  '/reviews/:reviewId/restore',
  validate({ params: adminReviewIdParamsSchema }),
  handleRestoreReview,
);

adminRouter.get(
  '/payments',
  validate({ query: adminPaymentsQuerySchema }),
  handleListAdminPayments,
);
adminRouter.post(
  '/payments/:paymentId/mark-refunded',
  validate({ params: adminPaymentIdParamsSchema }),
  handleMarkPaymentRefunded,
);
