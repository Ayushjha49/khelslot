import type { RequestHandler } from 'express';

import { AppError } from '../lib/app-error.js';
import { isDemoAccount } from '../modules/auth/auth.service.js';
import { getAuthUser } from './require-auth.js';

export const DEMO_ACCOUNT_MESSAGE = 'This is disabled on the demo account.';

/**
 * 403 for the public demo logins on actions that would change what every visitor sees: venue and
 * court details, photos, reviews and replies, hiding or deleting things. Anyone can log in as the
 * demo player or owner, so these would let a stranger deface the public site. Everything else
 * (booking, paying, the calendar, walk-ins, blocks, prices and hours) keeps working, and the
 * nightly demo reset undoes it. Mount it right after the auth guard, before validation, so a demo
 * user gets this message rather than a form error.
 */
export const blockDemoAccounts: RequestHandler = async (req, _res, next) => {
  if (await isDemoAccount(getAuthUser(req).id)) {
    throw new AppError(403, DEMO_ACCOUNT_MESSAGE, 'DEMO_ACCOUNT_READ_ONLY');
  }
  next();
};
