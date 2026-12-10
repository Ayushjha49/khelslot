import { Router } from 'express';

import { requireAuth } from '../../middleware/require-auth.js';
import { requireRole } from '../../middleware/require-role.js';
import { validate } from '../../middleware/validate.js';
import { handleGetVenueCalendar } from './calendar.controller.js';
import { venueCalendarQuerySchema, venueIdForCalendarParamsSchema } from './calendar.schema.js';

/**
 * Mounted at /api/me/venues/:venueId/calendar: a read of the owner's own venue, so it lives under
 * /api/me/ (docs/CONVENTIONS.md). "Is it YOUR venue" is checked in the service.
 */
export const venueCalendarRouter = Router({ mergeParams: true });

venueCalendarRouter.get(
  '/',
  requireAuth,
  requireRole('OWNER'),
  validate({ params: venueIdForCalendarParamsSchema, query: venueCalendarQuerySchema }),
  handleGetVenueCalendar,
);
