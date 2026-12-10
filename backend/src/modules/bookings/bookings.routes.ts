import { Router } from 'express';

import { requireAuth } from '../../middleware/require-auth.js';
import { requireRole } from '../../middleware/require-role.js';
import { validate } from '../../middleware/validate.js';
import {
  handleCancelBooking,
  handleCreateBooking,
  handleGetMyBooking,
  handleListMyBookings,
} from './bookings.controller.js';
import { bookingIdParamsSchema, createBookingSchema } from './bookings.schema.js';

// Online bookings are a player thing. Owners add walk-in bookings from their own dashboard later.
// "Is this YOUR booking" is checked in the service (getOwnedBookingOrThrow).
const playerOnly = [requireAuth, requireRole('PLAYER')];

/** Mounted at /api/bookings. */
export const bookingsRouter = Router();

bookingsRouter.use(playerOnly);
bookingsRouter.post('/', validate({ body: createBookingSchema }), handleCreateBooking);
bookingsRouter.get('/:id', validate({ params: bookingIdParamsSchema }), handleGetMyBooking);
// An action, not a field edit (docs/CONVENTIONS.md: non-CRUD action as a sub-path).
bookingsRouter.post(
  '/:id/cancel',
  validate({ params: bookingIdParamsSchema }),
  handleCancelBooking,
);

/** Mounted at /api/me/bookings: the logged-in player's own bookings. */
export const myBookingsRouter = Router();

myBookingsRouter.use(playerOnly);
myBookingsRouter.get('/', handleListMyBookings);
