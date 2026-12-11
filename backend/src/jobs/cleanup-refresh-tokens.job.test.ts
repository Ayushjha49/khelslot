import { describe, expect, it } from 'vitest';

import { prisma } from '../lib/prisma.js';
import { createTestUser } from '../test/helpers.js';
import { deleteExpiredRefreshTokens } from './cleanup-refresh-tokens.job.js';

const DAY_MS = 24 * 60 * 60_000;

describe('deleteExpiredRefreshTokens', () => {
  it('deletes expired tokens and keeps the ones that could still be used or reused', async () => {
    const { user } = await createTestUser('PLAYER');
    const token = (name: string, expiresInMs: number, isRevoked = false) =>
      prisma.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: name,
          expiresAt: new Date(Date.now() + expiresInMs),
          revokedAt: isRevoked ? new Date() : null,
        },
      });
    await token('expired', -DAY_MS);
    await token('expired-revoked', -DAY_MS, true);
    await token('valid', DAY_MS);
    await token('revoked-not-expired', DAY_MS, true);

    expect(await deleteExpiredRefreshTokens()).toBe(2);

    const left = await prisma.refreshToken.findMany({ select: { tokenHash: true } });
    expect(left.map((row) => row.tokenHash).sort()).toEqual(['revoked-not-expired', 'valid']);
  });
});
