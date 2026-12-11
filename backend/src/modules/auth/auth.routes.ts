import { Router } from 'express';

import { authRateLimit, loginAccountRateLimit } from '../../middleware/rate-limit.js';
import { requireAuth } from '../../middleware/require-auth.js';
import { validate } from '../../middleware/validate.js';
import {
  handleGetMe,
  handleLogin,
  handleLogout,
  handleRefresh,
  handleRegister,
} from './auth.controller.js';
import { loginSchema, registerSchema } from './auth.schema.js';

export const authRouter = Router();

// Rate limit first: a flood of requests is rejected before any validation or bcrypt work.
// Login also limits failed attempts per account, after validate has normalised the email.
authRouter.post('/register', authRateLimit, validate({ body: registerSchema }), handleRegister);
authRouter.post(
  '/login',
  authRateLimit,
  validate({ body: loginSchema }),
  loginAccountRateLimit,
  handleLogin,
);

// These two authenticate with the httpOnly cookie, not the access token: refresh is exactly
// what you call when the access token has expired, and logout must work in that state too.
authRouter.post('/refresh', handleRefresh);
authRouter.post('/logout', handleLogout);

authRouter.get('/me', requireAuth, handleGetMe);
