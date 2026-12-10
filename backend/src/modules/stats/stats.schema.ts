import { z } from 'zod';

export const venueIdForStatsParamsSchema = z.object({
  venueId: z.uuid('must be a valid venue id'),
});
