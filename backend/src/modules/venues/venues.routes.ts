import { Router } from 'express';

import { blockDemoAccounts } from '../../middleware/block-demo-accounts.js';
import { requireAuth } from '../../middleware/require-auth.js';
import { requireRole } from '../../middleware/require-role.js';
import { validate } from '../../middleware/validate.js';
import {
  handleCreateVenue,
  handleDeactivateVenue,
  handleDeleteVenue,
  handleGetMyVenue,
  handleGetPublicVenue,
  handleListMyVenues,
  handleListPublicVenues,
  handleReactivateVenue,
  handleResubmitVenue,
  handleUpdateVenue,
} from './venues.controller.js';
import {
  createVenueSchema,
  listPublicVenuesQuerySchema,
  updateVenueSchema,
  venueIdParamsSchema,
  venueSlugParamsSchema,
} from './venues.schema.js';

// Role check only: "is this one of YOUR venues" happens in the service (getOwnedVenueOrThrow).
const ownerOnly = [requireAuth, requireRole('OWNER')];

/** Mounted at /api/venues. Guards are per route: the two GETs are public, the rest owner-only. */
export const venuesRouter = Router();

// Public browsing: no login. The service only ever returns approved, active venues.
venuesRouter.get('/', validate({ query: listPublicVenuesQuerySchema }), handleListPublicVenues);
// By slug, not id: readable, shareable URLs (/venues/kalanki-futsal). No clash with the owner
// routes below: those use other methods (PATCH, DELETE, POST) on /:venueId.
venuesRouter.get('/:slug', validate({ params: venueSlugParamsSchema }), handleGetPublicVenue);

venuesRouter.post('/', ownerOnly, validate({ body: createVenueSchema }), handleCreateVenue);
venuesRouter.patch(
  '/:venueId',
  ownerOnly,
  blockDemoAccounts,
  validate({ params: venueIdParamsSchema, body: updateVenueSchema }),
  handleUpdateVenue,
);
// Actions, not field edits (docs/CONVENTIONS.md: non-CRUD action as a sub-path).
venuesRouter.post(
  '/:venueId/deactivate',
  ownerOnly,
  blockDemoAccounts,
  validate({ params: venueIdParamsSchema }),
  handleDeactivateVenue,
);
venuesRouter.post(
  '/:venueId/reactivate',
  ownerOnly,
  validate({ params: venueIdParamsSchema }),
  handleReactivateVenue,
);
venuesRouter.post(
  '/:venueId/resubmit',
  ownerOnly,
  validate({ params: venueIdParamsSchema }),
  handleResubmitVenue,
);
venuesRouter.delete(
  '/:venueId',
  ownerOnly,
  blockDemoAccounts,
  validate({ params: venueIdParamsSchema }),
  handleDeleteVenue,
);

/** Mounted at /api/me/venues: the logged-in owner's own venues, in any status. */
export const myVenuesRouter = Router();

myVenuesRouter.use(ownerOnly);
myVenuesRouter.get('/', handleListMyVenues);
myVenuesRouter.get('/:venueId', validate({ params: venueIdParamsSchema }), handleGetMyVenue);
