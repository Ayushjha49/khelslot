import type { RequestHandler } from 'express';

import { getAuthUser } from '../../middleware/require-auth.js';
import type { InitiatePaymentInput, VerifyPaymentInput } from './payments.schema.js';
import { startKhaltiPayment, verifyKhaltiPayment } from './payments.service.js';

export const handleInitiateKhaltiPayment: RequestHandler = async (req, res) => {
  const { bookingId } = req.body as InitiatePaymentInput;
  const data = await startKhaltiPayment(getAuthUser(req).id, bookingId);
  res.status(201).json({ success: true, data });
};

export const handleVerifyKhaltiPayment: RequestHandler = async (req, res) => {
  const { pidx } = req.body as VerifyPaymentInput;
  const data = await verifyKhaltiPayment(getAuthUser(req).id, pidx);
  res.json({ success: true, data });
};
