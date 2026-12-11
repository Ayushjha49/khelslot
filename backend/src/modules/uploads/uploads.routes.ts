import { Router } from 'express';

import { blockDemoAccounts } from '../../middleware/block-demo-accounts.js';
import { requireAuth } from '../../middleware/require-auth.js';
import { requireRole } from '../../middleware/require-role.js';
import { handleCreateVenueImageSignature } from './uploads.controller.js';

/**
 * Mounted at /api/uploads. Owners only: a signature lets its holder upload into our Cloudinary
 * account for an hour. Attaching the image to a venue is a separate, ownership-checked PATCH.
 */
export const uploadsRouter = Router();

uploadsRouter.post(
  '/venue-image-signature',
  requireAuth,
  requireRole('OWNER'),
  blockDemoAccounts,
  handleCreateVenueImageSignature,
);
