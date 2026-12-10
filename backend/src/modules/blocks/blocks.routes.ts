import { Router } from 'express';

import { requireAuth } from '../../middleware/require-auth.js';
import { requireRole } from '../../middleware/require-role.js';
import { validate } from '../../middleware/validate.js';
import { handleCreateBlock, handleDeleteBlock } from './blocks.controller.js';
import {
  blockIdParamsSchema,
  courtIdForBlocksParamsSchema,
  createBlockSchema,
} from './blocks.schema.js';

// Role check only; "is this court/block at YOUR venue" happens in the service.
const ownerOnly = [requireAuth, requireRole('OWNER')];

/** Mounted at /api/courts/:courtId/blocks (mergeParams: `:courtId` is in the parent path). */
export const courtBlocksRouter = Router({ mergeParams: true });

courtBlocksRouter.post(
  '/',
  ownerOnly,
  validate({ params: courtIdForBlocksParamsSchema, body: createBlockSchema }),
  handleCreateBlock,
);

/** Mounted at /api/blocks. Once created, a block is addressed by its own id. */
export const blocksRouter = Router();

blocksRouter.delete(
  '/:blockId',
  ownerOnly,
  validate({ params: blockIdParamsSchema }),
  handleDeleteBlock,
);
