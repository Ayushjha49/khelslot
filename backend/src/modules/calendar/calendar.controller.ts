import type { RequestHandler } from 'express';

import { getAuthUser } from '../../middleware/require-auth.js';
import type { VenueCalendarQuery } from './calendar.schema.js';
import { getVenueCalendar } from './calendar.service.js';

export const handleGetVenueCalendar: RequestHandler = async (req, res) => {
  const { venueId } = res.locals.params as { venueId: string };
  const calendar = await getVenueCalendar(
    venueId,
    getAuthUser(req).id,
    res.locals.query as VenueCalendarQuery,
  );
  res.json({ success: true, data: calendar });
};
