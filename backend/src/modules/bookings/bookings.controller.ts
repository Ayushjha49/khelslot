import type { RequestHandler, Response } from 'express';

import { getAuthUser } from '../../middleware/require-auth.js';
import type { CreateBookingInput, CreateWalkInInput } from './bookings.schema.js';
import { cancelBooking, createBooking, getMyBooking, getMyBookings } from './bookings.service.js';
import {
  cancelWalkInBooking,
  createWalkInBooking,
  markAttendance,
} from './owner-bookings.service.js';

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
  const user = getAuthUser(req);
  const booking =
    user.role === 'OWNER'
      ? await cancelWalkInBooking(getBookingId(res), user.id)
      : await cancelBooking(getBookingId(res), user.id);
  res.json({ success: true, data: { booking } });
};

export const handleListMyBookings: RequestHandler = async (req, res) => {
  const data = await getMyBookings(getAuthUser(req).id);
  res.json({ success: true, data });
};

export const handleCreateWalkIn: RequestHandler = async (req, res) => {
  const { courtId } = res.locals.params as { courtId: string };
  const booking = await createWalkInBooking(
    courtId,
    getAuthUser(req).id,
    req.body as CreateWalkInInput,
  );
  res.status(201).json({ success: true, data: { booking } });
};

export const handleMarkCompleted: RequestHandler = async (req, res) => {
  const booking = await markAttendance(getBookingId(res), getAuthUser(req).id, 'COMPLETED');
  res.json({ success: true, data: { booking } });
};

export const handleMarkNoShow: RequestHandler = async (req, res) => {
  const booking = await markAttendance(getBookingId(res), getAuthUser(req).id, 'NO_SHOW');
  res.json({ success: true, data: { booking } });
};
