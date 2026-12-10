import type { AuthUser } from '../modules/auth/auth.tokens.js';

// Declaration merging: teaches TypeScript that Express's Request can carry `user`.
// It's optional because only routes behind `requireAuth` have it; use `getAuthUser(req)` there.
declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export {};
