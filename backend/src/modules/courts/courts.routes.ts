import { Router } from 'express';

import { blockDemoAccounts } from '../../middleware/block-demo-accounts.js';
import { requireAuth } from '../../middleware/require-auth.js';
import { requireRole } from '../../middleware/require-role.js';
import { validate } from '../../middleware/validate.js';
import {
  handleCreateCourt,
  handleDeleteCourt,
  handleReplaceCourtSchedule,
  handleUpdateCourt,
} from './courts.controller.js';
import {
  courtIdParamsSchema,
  courtScheduleSchema,
  createCourtSchema,
  updateCourtSchema,
  venueIdForCourtsParamsSchema,
} from './courts.schema.js';

// Role check only; "is this court in YOUR venue" happens in the service.
const ownerOnly = [requireAuth, requireRole('OWNER')];

/**
 * Mounted at /api/venues/:venueId/courts. `mergeParams: true` lets this router see `:venueId`,
 * which belongs to the PARENT path; without it, req.params here would be empty.
 */
export const venueCourtsRouter = Router({ mergeParams: true });

venueCourtsRouter.post(
  '/',
  ownerOnly,
  blockDemoAccounts,
  validate({ params: venueIdForCourtsParamsSchema, body: createCourtSchema }),
  handleCreateCourt,
);

/** Mounted at /api/courts. Once created, a court is addressed by its own id. */
export const courtsRouter = Router();

courtsRouter.patch(
  '/:courtId',
  ownerOnly,
  blockDemoAccounts,
  validate({ params: courtIdParamsSchema, body: updateCourtSchema }),
  handleUpdateCourt,
);
courtsRouter.delete(
  '/:courtId',
  ownerOnly,
  blockDemoAccounts,
  validate({ params: courtIdParamsSchema }),
  handleDeleteCourt,
);
// PUT, not PATCH: the body is the court's complete week and replaces what's stored.
courtsRouter.put(
  '/:courtId/schedule',
  ownerOnly,
  validate({ params: courtIdParamsSchema, body: courtScheduleSchema }),
  handleReplaceCourtSchedule,
);
