import { Router } from 'express';

import { validate } from '../../middleware/validate.js';
import { handleGetCourtSlots } from './slots.controller.js';
import { courtSlotsParamsSchema, courtSlotsQuerySchema } from './slots.schema.js';

/**
 * Mounted at /api/courts, next to the owner's court routes. Public: browsing availability needs
 * no login (booking will).
 */
export const courtSlotsRouter = Router();

courtSlotsRouter.get(
  '/:courtId/slots',
  validate({ params: courtSlotsParamsSchema, query: courtSlotsQuerySchema }),
  handleGetCourtSlots,
);
