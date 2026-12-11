import type { Request } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

import { env } from '../config/env.js';
import { AppError } from '../lib/app-error.js';

const MINUTE_MS = 60 * 1000;

interface RateLimitOptions {
  windowMs: number;
  limit: number;
  /** 'ip' for anonymous endpoints; 'user' (falls back to IP) for endpoints behind requireAuth. */
  keyBy: 'ip' | 'user';
  /** Exported for the rate-limit tests, which need a limiter that does count. */
  isEnabled?: boolean;
}

/**
 * Builds a rate limiter. Counters live in memory, so they reset on restart and aren't shared
 * between server instances; a Redis store would fix that if we ever run more than one.
 *
 * Why key by user after login: in Nepal many players share one public IP (mobile carrier NAT,
 * a college Wi-Fi). An IP limit on booking would let one busy campus lock everyone else out,
 * while a per-user limit stops exactly the one account that is hammering us.
 */
export function createRateLimit({
  windowMs,
  limit,
  keyBy,
  isEnabled = env.NODE_ENV !== 'test',
}: RateLimitOptions) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8', // tells the client its limit via a `RateLimit` header
    legacyHeaders: false,
    // ipKeyGenerator groups IPv6 addresses by /56 block: one home connection gets a whole block,
    // so counting single IPv6 addresses would let a client dodge the limit by rotating them.
    keyGenerator: (req: Request) =>
      keyBy === 'user' && req.user ? `user:${req.user.id}` : ipKeyGenerator(req.ip ?? ''),
    // Tests fire many requests in a row from the same IP.
    skip: () => !isEnabled,
    // Go through the central error handler so the response has our usual error shape.
    handler: (_req, _res, next) => {
      next(new AppError(429, 'Too many requests, please try again later', 'TOO_MANY_REQUESTS'));
    },
  });
}

/** A ceiling for the whole API, per IP: generous for people, stops a runaway script. */
export const apiRateLimit = createRateLimit({ windowMs: MINUTE_MS, limit: 300, keyBy: 'ip' });

/** Slows down password guessing and signup spam: 20 login/register attempts per IP per 15 min. */
export const authRateLimit = createRateLimit({ windowMs: 15 * MINUTE_MS, limit: 20, keyBy: 'ip' });

/**
 * Writes that cost us something (a hold blocks a slot for 10 min, a payment calls Khalti, a review
 * is public): 30 per user per 10 minutes, far above what a real player needs.
 * Mount it AFTER requireAuth, so the user is known.
 */
export const writeRateLimit = createRateLimit({
  windowMs: 10 * MINUTE_MS,
  limit: 30,
  keyBy: 'user',
});
