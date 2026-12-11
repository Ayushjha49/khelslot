import { Router } from 'express';

import { writeRateLimit } from '../../middleware/rate-limit.js';
import { requireAuth } from '../../middleware/require-auth.js';
import { requireRole } from '../../middleware/require-role.js';
import { validate } from '../../middleware/validate.js';
import {
  handleCancelBooking,
  handleCreateBooking,
  handleCreateWalkIn,
  handleGetMyBooking,
  handleListMyBookings,
  handleMarkCompleted,
  handleMarkNoShow,
} from './bookings.controller.js';
import {
  bookingIdParamsSchema,
  courtIdForWalkInsParamsSchema,
  createBookingSchema,
  createWalkInSchema,
} from './bookings.schema.js';

// Online bookings are a player thing; walk-ins and attendance marks are the venue owner's.
// "Is this YOUR booking / YOUR venue's booking" is checked in the services.
const playerOnly = [requireAuth, requireRole('PLAYER')];
const ownerOnly = [requireAuth, requireRole('OWNER')];
// Writes that block a slot (holds, walk-ins, cancels) also get `writeRateLimit`, placed after the
// guard: it counts per user, so the user must already be known.

/** Mounted at /api/bookings. Guards are per route: players and owners act on the same bookings. */
export const bookingsRouter = Router();

bookingsRouter.post(
  '/',
  playerOnly,
  writeRateLimit,
  validate({ body: createBookingSchema }),
  handleCreateBooking,
);
bookingsRouter.get(
  '/:id',
  playerOnly,
  validate({ params: bookingIdParamsSchema }),
  handleGetMyBooking,
);
// Actions, not field edits (docs/CONVENTIONS.md: non-CRUD action as a sub-path).
// Cancel is one action for both roles: a player cancels their own booking, an owner a walk-in at
// their venue. The controller picks the service by role; each service enforces its own rules.
bookingsRouter.post(
  '/:id/cancel',
  requireAuth,
  requireRole('PLAYER', 'OWNER'),
  writeRateLimit,
  validate({ params: bookingIdParamsSchema }),
  handleCancelBooking,
);
bookingsRouter.post(
  '/:id/complete',
  ownerOnly,
  validate({ params: bookingIdParamsSchema }),
  handleMarkCompleted,
);
bookingsRouter.post(
  '/:id/no-show',
  ownerOnly,
  validate({ params: bookingIdParamsSchema }),
  handleMarkNoShow,
);

/** Mounted at /api/me/bookings: the logged-in player's own bookings. */
export const myBookingsRouter = Router();

myBookingsRouter.use(playerOnly);
myBookingsRouter.get('/', handleListMyBookings);

/** Mounted at /api/courts/:courtId/walk-ins (mergeParams: `:courtId` is in the parent path). */
export const courtWalkInsRouter = Router({ mergeParams: true });

courtWalkInsRouter.post(
  '/',
  ownerOnly,
  writeRateLimit,
  validate({ params: courtIdForWalkInsParamsSchema, body: createWalkInSchema }),
  handleCreateWalkIn,
);
