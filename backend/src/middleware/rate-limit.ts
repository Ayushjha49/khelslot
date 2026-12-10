import { rateLimit } from 'express-rate-limit';

import { env } from '../config/env.js';
import { AppError } from '../lib/app-error.js';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

/**
 * Slows down password guessing and signup spam: max 20 login/register attempts per IP
 * per 15 minutes. Counters live in memory, so they reset on restart and aren't shared between
 * server instances; a Redis store would fix that if we ever run more than one.
 */
export const authRateLimit = rateLimit({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: 20,
  standardHeaders: 'draft-8', // tells the client its limit via a `RateLimit` header
  legacyHeaders: false,
  // Tests fire many logins in a row from the same IP.
  skip: () => env.NODE_ENV === 'test',
  // Go through the central error handler so the response has our usual error shape.
  handler: (_req, _res, next) => {
    next(new AppError(429, 'Too many attempts, please try again later', 'TOO_MANY_REQUESTS'));
  },
});
