import bcrypt from 'bcrypt';

import { env } from '../../config/env.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { prisma } from '../../lib/prisma.js';
import { isUniqueConstraintError } from '../../lib/prisma-errors.js';
import type { LoginInput, RegisterInput } from './auth.schema.js';
import { generateRefreshToken, hashToken, signAccessToken } from './auth.tokens.js';

// Each +1 doubles the work. 12 takes ~250 ms: unnoticeable for one login, crippling for an
// attacker trying billions of guesses against a leaked hash.
const BCRYPT_ROUNDS = 12;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

// The only user fields that ever leave the server. `passwordHash` can't leak if it's never selected.
const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export type PublicUser = Prisma.UserGetPayload<{ select: typeof publicUserSelect }>;

/** Everything the controller needs: data for the body, and the refresh token for the cookie. */
export type AuthSession = {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
};

// Compared against when the email doesn't exist, so "unknown email" takes as long as
// "wrong password". Otherwise response time would reveal which emails are registered.
const dummyPasswordHash = bcrypt.hash('timing-attack-dummy-password', BCRYPT_ROUNDS);

export async function registerUser(input: RegisterInput): Promise<AuthSession> {
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

  try {
    const user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        phone: input.phone,
        role: input.role,
        passwordHash,
      },
      select: publicUserSelect,
    });
    return await createSession(user);
  } catch (error) {
    // The unique index on email decides (see isUniqueConstraintError for why).
    if (isUniqueConstraintError(error)) {
      throw new AppError(409, 'This email is already registered', 'EMAIL_TAKEN');
    }
    throw error;
  }
}

export async function loginUser(input: LoginInput): Promise<AuthSession> {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    select: { ...publicUserSelect, passwordHash: true, deactivatedAt: true },
  });

  const isPasswordValid = await bcrypt.compare(
    input.password,
    user?.passwordHash ?? (await dummyPasswordHash),
  );

  // One message for both cases: never tell an attacker whether the email exists.
  if (!user || !isPasswordValid) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  // Only after the password check: telling a stranger "this account is deactivated" would confirm
  // the email exists. With the right password it's the owner of the account asking.
  if (user.deactivatedAt) {
    throw accountDeactivatedError();
  }

  const { passwordHash, deactivatedAt, ...publicUser } = user; // drop internal fields
  return createSession(publicUser);
}

/**
 * Trades a refresh token for a new session. The old token is revoked (rotation), so each refresh
 * token works exactly once. If a token that was already used shows up again, someone has a copy:
 * we revoke every session of that user, forcing the real user AND the thief to log in again.
 */
export async function rotateRefreshToken(refreshToken: string | undefined): Promise<AuthSession> {
  if (!refreshToken) {
    throw new AppError(401, 'Missing refresh token', 'UNAUTHORIZED');
  }

  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(refreshToken) },
    include: { user: { select: { ...publicUserSelect, deactivatedAt: true } } },
  });

  if (!stored) {
    throw new AppError(401, 'Invalid refresh token', 'UNAUTHORIZED');
  }

  if (stored.revokedAt) {
    // Outside any transaction on purpose: the throw below must not roll this back.
    await revokeAllUserTokens(stored.userId);
    throw new AppError(401, 'Refresh token was already used', 'REFRESH_TOKEN_REUSED');
  }

  if (stored.expiresAt <= new Date()) {
    throw new AppError(401, 'Refresh token expired', 'UNAUTHORIZED');
  }

  // Deactivation revokes every refresh token already, so this only matters for a token issued in
  // the instant between the admin's click and that revoke. Belt and braces.
  if (stored.user.deactivatedAt) {
    throw accountDeactivatedError(401);
  }
  const { deactivatedAt, ...sessionUser } = stored.user;

  // Revoke the old token and create the new one atomically: never both valid, never neither.
  return prisma.$transaction(async (tx) => {
    // `revokedAt: null` in the WHERE makes this a compare-and-set: if two requests race with the
    // same token, only one of them updates a row. The loser gets a 401 instead of a second session.
    const { count } = await tx.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (count === 0) {
      throw new AppError(401, 'Invalid refresh token', 'UNAUTHORIZED');
    }
    return createSession(sessionUser, tx);
  });
}

/** Logout. Idempotent: an unknown or already-revoked token is simply ignored. */
export async function revokeRefreshToken(refreshToken: string | undefined): Promise<void> {
  if (!refreshToken) return;

  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(refreshToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

/** Fresh from the DB, not from the token: name/email changes show up immediately. */
export async function getCurrentUser(userId: string): Promise<PublicUser> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { ...publicUserSelect, deactivatedAt: true },
  });
  if (!user) {
    // Valid token, but the account was deleted since it was issued.
    throw new AppError(401, 'User no longer exists', 'UNAUTHORIZED');
  }
  if (user.deactivatedAt) {
    throw accountDeactivatedError(401);
  }
  const { deactivatedAt, ...publicUser } = user;
  return publicUser;
}

/**
 * 403 at login (right password, but the door is closed); 401 where a token was presented, so the
 * frontend treats it like any other dead session and logs out.
 */
function accountDeactivatedError(statusCode: 401 | 403 = 403): AppError {
  return new AppError(
    statusCode,
    'This account has been deactivated. Contact support if you think this is a mistake.',
    'ACCOUNT_DEACTIVATED',
  );
}

/** Logs a user out everywhere. Used on refresh-token reuse and when an admin deactivates them. */
export async function revokeAllUserTokens(userId: string): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

/** Issues both tokens. Only the refresh token's HASH is stored; the raw value goes to the cookie. */
async function createSession(
  user: PublicUser,
  db: Prisma.TransactionClient = prisma,
): Promise<AuthSession> {
  const refreshToken = generateRefreshToken();
  const refreshTokenExpiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * MS_PER_DAY);

  await db.refreshToken.create({
    data: { userId: user.id, tokenHash: hashToken(refreshToken), expiresAt: refreshTokenExpiresAt },
  });

  return {
    user,
    accessToken: signAccessToken({ id: user.id, role: user.role }),
    refreshToken,
    refreshTokenExpiresAt,
  };
}

/**
 * True for the public demo logins (DEMO_ACCOUNT_EMAILS): their password is in the README, so
 * anyone can use them. Looked up by id because the access token carries no email, and the seed
 * recreates the demo users (new ids) on every reset.
 */
export async function isDemoAccount(userId: string): Promise<boolean> {
  if (env.DEMO_ACCOUNT_EMAILS.size === 0) return false; // the usual case locally: no query
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  return user !== null && env.DEMO_ACCOUNT_EMAILS.has(user.email);
}
