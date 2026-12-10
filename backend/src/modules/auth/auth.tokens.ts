import { createHash, randomBytes } from 'node:crypto';

import jwt from 'jsonwebtoken';
import { z } from 'zod';

import { env } from '../../config/env.js';
import { Role } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';

/** Who is making the request, as proven by a valid access token. Set on `req.user`. */
export type AuthUser = { id: string; role: Role };

// Pin the algorithm on both sides: never let the token's own header pick it
// (the classic "alg: none" attack).
const JWT_ALGORITHM = 'HS256';

const accessTokenPayloadSchema = z.object({
  sub: z.uuid(),
  role: z.enum(Role),
});

/**
 * Short-lived, stateless proof of identity. Signed, NOT encrypted: anyone can base64-decode it
 * and read `sub` and `role`, so never put secrets in it. Nobody can change it without the secret.
 */
export function signAccessToken(user: AuthUser): string {
  return jwt.sign({ role: user.role }, env.JWT_ACCESS_SECRET, {
    subject: user.id,
    expiresIn: env.ACCESS_TOKEN_TTL_MINUTES * 60, // seconds
    algorithm: JWT_ALGORITHM,
  });
}

/** Throws 401 if the token is forged, expired or malformed. */
export function verifyAccessToken(token: string): AuthUser {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: [JWT_ALGORITHM] });
    const payload = accessTokenPayloadSchema.parse(decoded);
    return { id: payload.sub, role: payload.role };
  } catch {
    throw new AppError(401, 'Invalid or expired access token', 'UNAUTHORIZED');
  }
}

/**
 * The refresh token is NOT a JWT: it's just 256 random bits. It's checked against the database
 * anyway (so it can be revoked), so it doesn't need to carry any data or a signature.
 */
export function generateRefreshToken(): string {
  return randomBytes(32).toString('base64url');
}

/**
 * SHA-256, not bcrypt: the token is already random (nothing to brute-force), and we must find it
 * by its hash with a unique-index lookup, which bcrypt's per-hash random salt makes impossible.
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
