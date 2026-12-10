import bcrypt from 'bcrypt';

import { env } from '../../config/env.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { prisma } from '../../lib/prisma.js';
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
    // Let the unique index decide instead of "findUnique, then create": two simultaneous signups
    // with the same email would both pass the find. P2002 = unique constraint violated.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new AppError(409, 'This email is already registered', 'EMAIL_TAKEN');
    }
    throw error;
  }
}

export async function loginUser(input: LoginInput): Promise<AuthSession> {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    select: { ...publicUserSelect, passwordHash: true },
  });

  const isPasswordValid = await bcrypt.compare(
    input.password,
    user?.passwordHash ?? (await dummyPasswordHash),
  );

  // One message for both cases: never tell an attacker whether the email exists.
  if (!user || !isPasswordValid) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const { passwordHash, ...publicUser } = user; // drop the hash before it can go anywhere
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
    include: { user: { select: publicUserSelect } },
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
    return createSession(stored.user, tx);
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
  const user = await prisma.user.findUnique({ where: { id: userId }, select: publicUserSelect });
  if (!user) {
    // Valid token, but the account was deleted since it was issued.
    throw new AppError(401, 'User no longer exists', 'UNAUTHORIZED');
  }
  return user;
}

async function revokeAllUserTokens(userId: string): Promise<void> {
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
