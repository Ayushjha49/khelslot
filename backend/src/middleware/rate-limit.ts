import type { Request } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

import { env } from '../config/env.js';
import { AppError } from '../lib/app-error.js';

const MINUTE_MS = 60 * 1000;

interface RateLimitOptions {
  windowMs: number;
  limit: number;
  /**
   * 'ip' for anonymous endpoints; 'user' (falls back to IP) for endpoints behind requireAuth;
   * 'email' for login, keyed by the account being tried (falls back to IP without an email).
   */
  keyBy: 'ip' | 'user' | 'email';
  /** Count only failed requests (4xx/5xx), so a correct login never uses up the allowance. */
  shouldCountOnlyFailures?: boolean;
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
  shouldCountOnlyFailures = false,
  isEnabled = env.NODE_ENV !== 'test',
}: RateLimitOptions) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8', // tells the client its limit via a `RateLimit` header
    legacyHeaders: false,
    // ipKeyGenerator groups IPv6 addresses by /56 block: one home connection gets a whole block,
    // so counting single IPv6 addresses would let a client dodge the limit by rotating them.
    keyGenerator: (req: Request) => {
      if (keyBy === 'user' && req.user) return `user:${req.user.id}`;
      const email: unknown = (req.body as { email?: unknown } | undefined)?.email;
      if (keyBy === 'email' && typeof email === 'string') return `email:${email}`;
      return ipKeyGenerator(req.ip ?? '');
    },
    skipSuccessfulRequests: shouldCountOnlyFailures,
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
 * Password guessing against one account, from any number of IPs: 10 failed logins per email per
 * 15 min. The IP limit alone can be dodged by spreading guesses over many addresses (or by faking
 * X-Forwarded-For when calling the API host directly). Only failures count, so the owner of the
 * account is never blocked by their own correct logins. Trade-off: someone who knows an email can
 * lock that account's login for 15 minutes on purpose; for a demo that's better than unlimited
 * guessing. Mount it AFTER validate, so the email is already trimmed and lowercased.
 */
export const loginAccountRateLimit = createRateLimit({
  windowMs: 15 * MINUTE_MS,
  limit: 10,
  keyBy: 'email',
  shouldCountOnlyFailures: true,
});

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
