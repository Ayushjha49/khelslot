import type { RequestHandler, Response } from 'express';

import { getAuthUser } from '../../middleware/require-auth.js';
import type { CreateBookingInput } from './bookings.schema.js';
import { cancelBooking, createBooking, getMyBooking, getMyBookings } from './bookings.service.js';

// Parsed by `validate({ params })` (see docs/CONVENTIONS.md, validation).
function getBookingId(res: Response): string {
  return (res.locals.params as { id: string }).id;
}

export const handleCreateBooking: RequestHandler = async (req, res) => {
  const { booking, isNew } = await createBooking(
    getAuthUser(req).id,
    req.body as CreateBookingInput,
  );
  // 201 = a new hold was created; 200 = you already held this slot, here it is again.
  res.status(isNew ? 201 : 200).json({ success: true, data: { booking } });
};

export const handleGetMyBooking: RequestHandler = async (req, res) => {
  const booking = await getMyBooking(getBookingId(res), getAuthUser(req).id);
  res.json({ success: true, data: { booking } });
};

export const handleCancelBooking: RequestHandler = async (req, res) => {
  const booking = await cancelBooking(getBookingId(res), getAuthUser(req).id);
  res.json({ success: true, data: { booking } });
};

export const handleListMyBookings: RequestHandler = async (req, res) => {
  const data = await getMyBookings(getAuthUser(req).id);
  res.json({ success: true, data });
};
