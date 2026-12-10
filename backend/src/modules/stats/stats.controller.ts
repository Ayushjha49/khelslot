import type { RequestHandler } from 'express';

import { getAuthUser } from '../../middleware/require-auth.js';
import { getVenueStats } from './stats.service.js';

export const handleGetVenueStats: RequestHandler = async (req, res) => {
  const { venueId } = res.locals.params as { venueId: string };
  const stats = await getVenueStats(venueId, getAuthUser(req).id);
  res.json({ success: true, data: stats });
};
