import type { RequestHandler, Response } from 'express';

import { getAuthUser } from '../../middleware/require-auth.js';
import type { CourtScheduleInput, CreateCourtInput, UpdateCourtInput } from './courts.schema.js';
import { createCourt, deleteCourt, replaceCourtSchedule, updateCourt } from './courts.service.js';

// Parsed by `validate({ params })` (see docs/CONVENTIONS.md, validation).
function getParams(res: Response) {
  return res.locals.params as { courtId: string; venueId: string };
}

export const handleCreateCourt: RequestHandler = async (req, res) => {
  const court = await createCourt(
    getParams(res).venueId,
    getAuthUser(req).id,
    req.body as CreateCourtInput,
  );
  res.status(201).json({ success: true, data: { court } });
};

export const handleUpdateCourt: RequestHandler = async (req, res) => {
  const court = await updateCourt(
    getParams(res).courtId,
    getAuthUser(req).id,
    req.body as UpdateCourtInput,
  );
  res.json({ success: true, data: { court } });
};

export const handleDeleteCourt: RequestHandler = async (req, res) => {
  await deleteCourt(getParams(res).courtId, getAuthUser(req).id);
  res.json({ success: true, data: null });
};

export const handleReplaceCourtSchedule: RequestHandler = async (req, res) => {
  const court = await replaceCourtSchedule(
    getParams(res).courtId,
    getAuthUser(req).id,
    req.body as CourtScheduleInput,
  );
  res.json({ success: true, data: { court } });
};
