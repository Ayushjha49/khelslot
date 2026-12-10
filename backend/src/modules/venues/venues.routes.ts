import { Router } from 'express';

import { requireAuth } from '../../middleware/require-auth.js';
import { requireRole } from '../../middleware/require-role.js';
import { validate } from '../../middleware/validate.js';
import {
  handleCreateVenue,
  handleDeactivateVenue,
  handleDeleteVenue,
  handleGetMyVenue,
  handleListMyVenues,
  handleReactivateVenue,
  handleUpdateVenue,
} from './venues.controller.js';
import { createVenueSchema, updateVenueSchema, venueIdParamsSchema } from './venues.schema.js';

// Role check only: "is this one of YOUR venues" happens in the service (getOwnedVenueOrThrow).
const ownerOnly = [requireAuth, requireRole('OWNER')];

/** Mounted at /api/venues. Guards are per route: public browsing routes will join this router. */
export const venuesRouter = Router();

venuesRouter.post('/', ownerOnly, validate({ body: createVenueSchema }), handleCreateVenue);
venuesRouter.patch(
  '/:venueId',
  ownerOnly,
  validate({ params: venueIdParamsSchema, body: updateVenueSchema }),
  handleUpdateVenue,
);
// Actions, not field edits (docs/CONVENTIONS.md: non-CRUD action as a sub-path).
venuesRouter.post(
  '/:venueId/deactivate',
  ownerOnly,
  validate({ params: venueIdParamsSchema }),
  handleDeactivateVenue,
);
venuesRouter.post(
  '/:venueId/reactivate',
  ownerOnly,
  validate({ params: venueIdParamsSchema }),
  handleReactivateVenue,
);
venuesRouter.delete(
  '/:venueId',
  ownerOnly,
  validate({ params: venueIdParamsSchema }),
  handleDeleteVenue,
);

/** Mounted at /api/me/venues: the logged-in owner's own venues, in any status. */
export const myVenuesRouter = Router();

myVenuesRouter.use(ownerOnly);
myVenuesRouter.get('/', handleListMyVenues);
myVenuesRouter.get('/:venueId', validate({ params: venueIdParamsSchema }), handleGetMyVenue);
