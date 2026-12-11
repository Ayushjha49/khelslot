import type { CookieOptions, Request, RequestHandler, Response } from 'express';

import { env } from '../../config/env.js';
import { getAuthUser } from '../../middleware/require-auth.js';
import type { LoginInput, RegisterInput } from './auth.schema.js';
import {
  type AuthSession,
  getCurrentUser,
  loginUser,
  registerUser,
  revokeRefreshToken,
  rotateRefreshToken,
} from './auth.service.js';

// HTTP only: read the request, call the service, shape the response. No business logic here.

const REFRESH_TOKEN_COOKIE = 'refreshToken';

const refreshCookieOptions: CookieOptions = {
  httpOnly: true, // JavaScript can't read it, so an XSS bug can't steal it
  secure: env.NODE_ENV === 'production', // HTTPS only in production; dev runs on plain http
  // Not sent on cross-site POSTs (basic CSRF protection). localhost:5173 → localhost:4000 is
  // same-SITE (ports don't count), so it works in dev. In production the browser calls the API on
  // the frontend's own domain (Vercel forwards /api to Render, see frontend/vercel.json), so the
  // cookie is first-party there too. `sameSite: 'none'` would make it a third-party cookie, which
  // Safari and iOS block by default: those users would be logged out on every reload.
  sameSite: 'lax',
  path: '/api/auth', // only sent to auth routes, not with every API call
};

// Body is already validated and normalized by `validate()`, so the cast is safe.
export const handleRegister: RequestHandler = async (req, res) => {
  const session = await registerUser(req.body as RegisterInput);
  sendSession(res, session, 201);
};

export const handleLogin: RequestHandler = async (req, res) => {
  const session = await loginUser(req.body as LoginInput);
  sendSession(res, session, 200);
};

export const handleRefresh: RequestHandler = async (req, res) => {
  const session = await rotateRefreshToken(readRefreshCookie(req));
  sendSession(res, session, 200);
};

export const handleLogout: RequestHandler = async (req, res) => {
  await revokeRefreshToken(readRefreshCookie(req));
  // Clearing needs the same path the cookie was set with, or the browser keeps it.
  const { httpOnly, secure, sameSite, path } = refreshCookieOptions;
  res.clearCookie(REFRESH_TOKEN_COOKIE, { httpOnly, secure, sameSite, path });
  res.json({ success: true, data: null });
};

export const handleGetMe: RequestHandler = async (req, res) => {
  const user = await getCurrentUser(getAuthUser(req).id);
  res.json({ success: true, data: { user } });
};

function sendSession(res: Response, session: AuthSession, statusCode: number): void {
  res.cookie(REFRESH_TOKEN_COOKIE, session.refreshToken, {
    ...refreshCookieOptions,
    expires: session.refreshTokenExpiresAt,
  });
  // The refresh token is deliberately NOT in the body: page JavaScript never sees it.
  res.status(statusCode).json({
    success: true,
    data: { user: session.user, accessToken: session.accessToken },
  });
}

function readRefreshCookie(req: Request): string | undefined {
  // cookie-parser types cookies as `any`; treat it as unknown and check.
  const value: unknown = req.cookies?.[REFRESH_TOKEN_COOKIE];
  return typeof value === 'string' ? value : undefined;
}
