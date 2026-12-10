import { Router } from 'express';

import { requireAuth } from '../../middleware/require-auth.js';
import { requireRole } from '../../middleware/require-role.js';
import { validate } from '../../middleware/validate.js';
import {
  handleCreateVenue,
  handleDeleteVenue,
  handleGetMyVenue,
  handleListMyVenues,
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
