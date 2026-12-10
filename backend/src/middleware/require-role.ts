import type { RequestHandler } from 'express';

import type { Role } from '../generated/prisma/client.js';
import { AppError } from '../lib/app-error.js';
import { getAuthUser } from './require-auth.js';

/**
 * Role-based access control. Use AFTER requireAuth:
 *   router.post('/venues', requireAuth, requireRole('OWNER'), createVenue)
 *
 * 401 = "who are you?" (no/invalid token, handled by requireAuth)
 * 403 = "I know who you are, but you're not allowed" (handled here)
 */
export function requireRole(...allowedRoles: Role[]): RequestHandler {
  return (req, _res, next) => {
    const user = getAuthUser(req);

    if (!allowedRoles.includes(user.role)) {
      throw new AppError(403, 'You do not have permission to do this', 'FORBIDDEN');
    }

    next();
  };
}
