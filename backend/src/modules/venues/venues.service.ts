import { Prisma, type Venue } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { prisma } from '../../lib/prisma.js';
import { slugify } from '../../lib/slugify.js';
import type { CreateVenueInput, UpdateVenueInput } from './venues.schema.js';

// Used when the name has nothing slug-able in it (e.g. written only in Devanagari).
const FALLBACK_SLUG = 'venue';
// Two owners creating "Kalanki Futsal" at the same instant can both pick the same free slug;
// the unique index rejects one of them, and that one simply tries again.
const MAX_SLUG_ATTEMPTS = 3;

/**
 * The ownership check. Every owner action on a venue (or on anything inside it) goes through this.
 *   - venue doesn't exist         → 404 NOT_FOUND
 *   - venue belongs to someone else → 403 FORBIDDEN
 *   - otherwise                   → the venue
 *
 * Why here and not in middleware: it needs a database read, and it's a business rule.
 * Services can be called from places that have no `req` (cron jobs, scripts, other services).
 */
export async function getOwnedVenueOrThrow(venueId: string, ownerId: string): Promise<Venue> {
  const venue = await prisma.venue.findUnique({ where: { id: venueId } });
  if (!venue) {
    throw new AppError(404, 'Venue not found', 'NOT_FOUND');
  }
  if (venue.ownerId !== ownerId) {
    throw new AppError(403, 'You can only manage your own venues', 'FORBIDDEN');
  }
  return venue;
}

export async function createVenue(ownerId: string, input: CreateVenueInput): Promise<Venue> {
  for (let attempt = 1; attempt <= MAX_SLUG_ATTEMPTS; attempt++) {
    const slug = await findFreeSlug(slugify(input.name) || FALLBACK_SLUG);
    try {
      // `status` is not set here: the schema default (PENDING_APPROVAL) applies, and nothing the
      // owner sends can change it. Only an admin approves.
      return await prisma.venue.create({ data: { ...input, ownerId, slug } });
    } catch (error) {
      const isSlugTaken =
        error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
      if (!isSlugTaken || attempt === MAX_SLUG_ATTEMPTS) throw error;
    }
  }
  // Unreachable: the loop either returns or throws. TypeScript can't see that.
  throw new Error('createVenue: slug retry loop exited unexpectedly');
}

/** All of the owner's venues, whatever their status, newest first. */
export async function listMyVenues(ownerId: string) {
  return prisma.venue.findMany({
    where: { ownerId },
    orderBy: { createdAt: 'desc' },
    include: { _count: { select: { courts: true } } },
  });
}

/** One venue with everything an owner edits: courts, their weekly hours and pricing. */
export async function getMyVenue(venueId: string, ownerId: string) {
  await getOwnedVenueOrThrow(venueId, ownerId);
  return prisma.venue.findUniqueOrThrow({
    where: { id: venueId },
    include: {
      courts: {
        orderBy: { name: 'asc' },
        include: {
          operatingHours: { orderBy: { dayOfWeek: 'asc' } },
          pricingRules: { orderBy: [{ dayOfWeek: 'asc' }, { startMinute: 'asc' }] },
        },
      },
    },
  });
}

export async function updateVenue(
  venueId: string,
  ownerId: string,
  input: UpdateVenueInput,
): Promise<Venue> {
  await getOwnedVenueOrThrow(venueId, ownerId);
  // The slug is deliberately NOT regenerated on rename: shared links must keep working.
  return prisma.venue.update({ where: { id: venueId }, data: input });
}

/**
 * The owner's on/off switch. Idempotent: deactivating an inactive venue just returns it.
 * Existing bookings are NOT touched: players who already booked can still play. An inactive venue
 * is hidden publicly and must refuse NEW bookings (the public listing and booking flow check it).
 */
export async function setVenueActive(
  venueId: string,
  ownerId: string,
  isActive: boolean,
): Promise<Venue> {
  const venue = await getOwnedVenueOrThrow(venueId, ownerId);
  if (venue.isActive === isActive) return venue;
  return prisma.venue.update({ where: { id: venueId }, data: { isActive } });
}

export async function deleteVenue(venueId: string, ownerId: string): Promise<void> {
  await getOwnedVenueOrThrow(venueId, ownerId);

  // Bookings are history (and money). The schema already refuses to delete a court with bookings
  // (onDelete: Restrict); checking first gives the owner a clear 409 instead of a 500.
  const bookingCount = await prisma.booking.count({ where: { court: { venueId } } });
  if (bookingCount > 0) {
    throw new AppError(
      409,
      'This venue has bookings, so it cannot be deleted',
      'VENUE_HAS_BOOKINGS',
    );
  }

  // Courts, their hours and pricing rules go with it (onDelete: Cascade in the schema).
  await prisma.venue.delete({ where: { id: venueId } });
}

/** "kalanki-futsal" if free, otherwise the first free "kalanki-futsal-2", "-3", … */
async function findFreeSlug(baseSlug: string): Promise<string> {
  const taken = await prisma.venue.findMany({
    where: { slug: { startsWith: baseSlug } },
    select: { slug: true },
  });
  const takenSlugs = new Set(taken.map((venue) => venue.slug));

  if (!takenSlugs.has(baseSlug)) return baseSlug;
  let suffix = 2;
  while (takenSlugs.has(`${baseSlug}-${suffix}`)) suffix++;
  return `${baseSlug}-${suffix}`;
}
