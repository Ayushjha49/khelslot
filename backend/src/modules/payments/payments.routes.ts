import { Router } from 'express';

import { requireAuth } from '../../middleware/require-auth.js';
import { requireRole } from '../../middleware/require-role.js';
import { validate } from '../../middleware/validate.js';
import { handleInitiateKhaltiPayment, handleVerifyKhaltiPayment } from './payments.controller.js';
import { initiatePaymentSchema, verifyPaymentSchema } from './payments.schema.js';

/** Mounted at /api/payments. Players pay for their own bookings (checked in the service). */
export const paymentsRouter = Router();

paymentsRouter.use(requireAuth, requireRole('PLAYER'));
paymentsRouter.post(
  '/khalti/initiate',
  validate({ body: initiatePaymentSchema }),
  handleInitiateKhaltiPayment,
);
paymentsRouter.post(
  '/khalti/verify',
  validate({ body: verifyPaymentSchema }),
  handleVerifyKhaltiPayment,
);
