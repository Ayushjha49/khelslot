import type { Request, RequestHandler } from 'express';

import { AppError } from '../lib/app-error.js';
import { type AuthUser, verifyAccessToken } from '../modules/auth/auth.tokens.js';

/**
 * 401 unless the request carries a valid `Authorization: Bearer <access token>` header.
 * On success, `req.user` is set for the handlers that follow.
 * No database lookup: the signature alone proves who you are. That's the point of a JWT.
 */
export const requireAuth: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : undefined;

  if (!token) {
    throw new AppError(401, 'Missing access token', 'UNAUTHORIZED');
  }

  req.user = verifyAccessToken(token);
  next();
};

/** For handlers behind `requireAuth`: returns `req.user` without a non-null assertion. */
export function getAuthUser(req: Request): AuthUser {
  if (!req.user) {
    // Only happens if a route forgot `requireAuth`: a bug, but fail closed, never open.
    throw new AppError(401, 'Not authenticated', 'UNAUTHORIZED');
  }
  return req.user;
}
