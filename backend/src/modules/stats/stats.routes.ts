import { Router } from 'express';

import { requireAuth } from '../../middleware/require-auth.js';
import { requireRole } from '../../middleware/require-role.js';
import { validate } from '../../middleware/validate.js';
import { handleGetVenueStats } from './stats.controller.js';
import { venueIdForStatsParamsSchema } from './stats.schema.js';

/** Mounted at /api/me/venues/:venueId/stats. "Is it YOUR venue" is checked in the service. */
export const venueStatsRouter = Router({ mergeParams: true });

venueStatsRouter.get(
  '/',
  requireAuth,
  requireRole('OWNER'),
  validate({ params: venueIdForStatsParamsSchema }),
  handleGetVenueStats,
);
