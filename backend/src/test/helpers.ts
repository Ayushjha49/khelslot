import { randomUUID } from 'node:crypto';

import { CourtType, VenueStatus, type Role } from '../generated/prisma/client.js';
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

type PublicTestVenueOptions = {
  name?: string;
  area?: string;
  address?: string;
  status?: VenueStatus;
  isActive?: boolean;
  /** One court per price (in paisa), each with a single all-day pricing rule. */
  courtPricesPaisa?: number[];
  createdAt?: Date;
};

/**
 * A venue as the public listing sees it: approved and active unless told otherwise, with one
 * court per given price so the "starting price" is easy to predict.
 */
export async function createPublicTestVenue(ownerId: string, options: PublicTestVenueOptions = {}) {
  const name = options.name ?? `Venue ${randomUUID()}`;
  return prisma.venue.create({
    data: {
      ...venueBody({ name }),
      area: options.area ?? 'Kalanki',
      address: options.address ?? 'Kalanki Chowk, Kathmandu',
      slug: `venue-${randomUUID()}`,
      ownerId,
      status: options.status ?? VenueStatus.APPROVED,
      isActive: options.isActive ?? true,
      createdAt: options.createdAt,
      courts: {
        create: (options.courtPricesPaisa ?? [150000]).map((pricePaisa, index) => ({
          name: `Court ${index + 1}`,
          type: CourtType.FIVE_A_SIDE,
          surface: 'Artificial turf',
          pricingRules: { create: { startMinute: 360, endMinute: 1320, pricePaisa } },
        })),
      },
    },
    include: { courts: true },
  });
}

/** Price of every slot on a bookable test court. */
export const BOOKABLE_COURT_PRICE_PAISA = 150000;

/**
 * A court players can book: approved, active venue, open 06:00–22:00 every day in 60-minute
 * slots at BOOKABLE_COURT_PRICE_PAISA.
 */
export async function createBookableTestCourt(ownerId: string) {
  const venue = await createPublicTestVenue(ownerId, {
    courtPricesPaisa: [BOOKABLE_COURT_PRICE_PAISA],
  });
  const court = venue.courts[0]!;
  await prisma.operatingHours.createMany({
    data: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
      courtId: court.id,
      dayOfWeek,
      openMinute: 360,
      closeMinute: 1320,
    })),
  });
  return { venue, court };
}
