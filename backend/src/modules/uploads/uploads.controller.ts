import type { RequestHandler } from 'express';

import { createVenueImageUploadSignature } from './uploads.service.js';

export const handleCreateVenueImageSignature: RequestHandler = (_req, res) => {
  res.json({ success: true, data: createVenueImageUploadSignature() });
};
