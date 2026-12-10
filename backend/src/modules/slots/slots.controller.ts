import type { RequestHandler, Response } from 'express';

import type { CourtSlotsQuery } from './slots.schema.js';
import { getCourtSlots } from './slots.service.js';

// Parsed by `validate({ params, query })` (see docs/CONVENTIONS.md, validation).
function getParams(res: Response) {
  return res.locals.params as { courtId: string };
}

export const handleGetCourtSlots: RequestHandler = async (_req, res) => {
  const { date } = res.locals.query as CourtSlotsQuery;
  const data = await getCourtSlots(getParams(res).courtId, date);
  res.json({ success: true, data });
};
