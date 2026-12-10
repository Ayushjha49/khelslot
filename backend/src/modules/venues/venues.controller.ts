import type { RequestHandler, Response } from 'express';

import { getAuthUser } from '../../middleware/require-auth.js';
import type { CreateVenueInput, UpdateVenueInput } from './venues.schema.js';
import {
  createVenue,
  deleteVenue,
  getMyVenue,
  listMyVenues,
  updateVenue,
} from './venues.service.js';

// `validate({ params })` put the parsed params here (Express 5's req.params is not re-assigned).
function getVenueId(res: Response): string {
  return (res.locals.params as { venueId: string }).venueId;
}

export const handleCreateVenue: RequestHandler = async (req, res) => {
  const venue = await createVenue(getAuthUser(req).id, req.body as CreateVenueInput);
  res.status(201).json({ success: true, data: { venue } });
};

export const handleListMyVenues: RequestHandler = async (req, res) => {
  const venues = await listMyVenues(getAuthUser(req).id);
  res.json({ success: true, data: { venues } });
};

export const handleGetMyVenue: RequestHandler = async (req, res) => {
  const venue = await getMyVenue(getVenueId(res), getAuthUser(req).id);
  res.json({ success: true, data: { venue } });
};

export const handleUpdateVenue: RequestHandler = async (req, res) => {
  const venue = await updateVenue(
    getVenueId(res),
    getAuthUser(req).id,
    req.body as UpdateVenueInput,
  );
  res.json({ success: true, data: { venue } });
};

export const handleDeleteVenue: RequestHandler = async (req, res) => {
  await deleteVenue(getVenueId(res), getAuthUser(req).id);
  res.json({ success: true, data: null });
};
