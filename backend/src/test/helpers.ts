import { randomUUID } from 'node:crypto';

import { CourtType, type Role } from '../generated/prisma/client.js';
import { prisma } from '../lib/prisma.js';
import { signAccessToken } from '../modules/auth/auth.tokens.js';

/**
 * A user straight in the DB plus a valid access token, skipping /auth/register.
 * Faster (no bcrypt) and keeps non-auth tests independent of the auth routes.
 */
export async function createTestUser(role: Role) {
  const user = await prisma.user.create({
    data: {
      name: `Test ${role.toLowerCase()}`,
      email: `${role.toLowerCase()}-${randomUUID()}@test.com`,
      phone: '9800000000',
      passwordHash: 'not-a-real-hash', // nobody logs in with it
      role,
    },
  });
  return { user, authHeader: `Bearer ${signAccessToken({ id: user.id, role: user.role })}` };
}

/** Valid body for POST /api/venues. */
export function venueBody(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Kalanki Futsal',
    description: 'A floodlit five-a-side court near the ring road.',
    area: 'Kalanki',
    city: 'Kathmandu',
    address: 'Kalanki Chowk, Kathmandu',
    phone: '014270004',
    ...overrides,
  };
}

/** A venue (with one court) owned by `ownerId`, created directly in the DB. */
export async function createTestVenue(ownerId: string) {
  return prisma.venue.create({
    data: {
      ...venueBody({ name: `Venue ${randomUUID()}` }),
      slug: `venue-${randomUUID()}`,
      ownerId,
      courts: {
        create: { name: 'Court A', type: CourtType.FIVE_A_SIDE, surface: 'Artificial turf' },
      },
    },
    include: { courts: true },
  });
}
