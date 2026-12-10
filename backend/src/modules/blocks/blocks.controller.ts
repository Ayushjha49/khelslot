import type { RequestHandler } from 'express';

import { getAuthUser } from '../../middleware/require-auth.js';
import type { CreateBlockInput } from './blocks.schema.js';
import { createBlock, deleteBlock } from './blocks.service.js';

export const handleCreateBlock: RequestHandler = async (req, res) => {
  const { courtId } = res.locals.params as { courtId: string };
  const block = await createBlock(courtId, getAuthUser(req).id, req.body as CreateBlockInput);
  res.status(201).json({ success: true, data: { block } });
};

export const handleDeleteBlock: RequestHandler = async (req, res) => {
  const { blockId } = res.locals.params as { blockId: string };
  await deleteBlock(blockId, getAuthUser(req).id);
  res.json({ success: true, data: null });
};
