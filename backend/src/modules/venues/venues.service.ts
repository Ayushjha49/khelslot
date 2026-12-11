import { Prisma, VenueStatus, type Venue } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { prisma } from '../../lib/prisma.js';
import { isUniqueConstraintError } from '../../lib/prisma-errors.js';
import { slugify } from '../../lib/slugify.js';
import type {
  CreateVenueInput,
  ListPublicVenuesQuery,
  UpdateVenueInput,
  VenueSort,
} from './venues.schema.js';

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
      if (!isUniqueConstraintError(error) || attempt === MAX_SLUG_ATTEMPTS) throw error;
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

/**
 * A rejected venue goes back into the admin's queue once the owner has fixed it (the reason is
 * kept, so the admin sees what was wrong last time). An explicit action rather than "any edit
 * resubmits", because the fix may be in the courts or photos, not in the venue's own fields,
 * and the owner decides when it's ready.
 *
 * Edits to an APPROVED venue do NOT send it back for approval: hiding a live venue (and its
 * bookable slots) for a typo fix would hurt owners and players. The admin can still take a venue
 * down by rejecting it.
 */
export async function resubmitVenue(venueId: string, ownerId: string): Promise<Venue> {
  const venue = await getOwnedVenueOrThrow(venueId, ownerId);
  if (venue.status === VenueStatus.PENDING_APPROVAL) return venue; // already waiting: idempotent
  if (venue.status !== VenueStatus.REJECTED) {
    throw new AppError(409, 'Only a rejected venue can be resubmitted', 'VENUE_NOT_REJECTED');
  }
  return prisma.venue.update({
    where: { id: venueId },
    data: { status: VenueStatus.PENDING_APPROVAL },
  });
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

// ─── Public browsing ─────────────────────────────────────────────────────────
// Everything below is for players and visitors: no login, and only PUBLIC venues.

/**
 * The one definition of "publicly visible": approved by an admin AND switched on by the owner.
 * Used by the list and the detail page, so a hidden venue can't leak through either.
 */
const PUBLIC_VENUE_WHERE = { status: VenueStatus.APPROVED, isActive: true } as const;
const PUBLIC_VENUE_SQL = Prisma.sql`v.status = ${VenueStatus.APPROVED}::venue_status AND v.is_active`;

/**
 * Per-venue numbers that need other tables, as SQL columns of a venue aliased `v`.
 * Shared by the list and the detail page so "starting price" means the same thing on both:
 *   - startingPricePaisa: the cheapest price rule of any ACTIVE court (null = nothing bookable yet)
 *   - courtCount: active courts only (inactive ones can't be booked)
 *   - averageRating: rounded to 1 decimal, null when there are no reviews; reviews removed by an
 *     admin don't count (here, or anywhere else)
 * Casts: Postgres COUNT returns bigint and AVG returns numeric, which the driver would hand us as
 * BigInt/Decimal objects; ::int and ::float8 give plain JS numbers.
 */
const VENUE_STATS_COLUMNS = Prisma.sql`
  (SELECT MIN(pr.price_paisa)
     FROM pricing_rules pr JOIN courts c ON c.id = pr.court_id
    WHERE c.venue_id = v.id AND c.is_active) AS "startingPricePaisa",
  (SELECT COUNT(*)::int FROM courts c WHERE c.venue_id = v.id AND c.is_active) AS "courtCount",
  (SELECT ROUND(AVG(r.rating), 1)::float8 FROM reviews r
    WHERE r.venue_id = v.id AND r.removed_at IS NULL) AS "averageRating",
  (SELECT COUNT(*)::int FROM reviews r
    WHERE r.venue_id = v.id AND r.removed_at IS NULL) AS "reviewCount"`;

type VenueStats = {
  startingPricePaisa: number | null;
  courtCount: number;
  averageRating: number | null;
  reviewCount: number;
};

/** One row of the public list: what a venue card shows. */
export type PublicVenueSummary = VenueStats & {
  id: string;
  name: string;
  slug: string;
  area: string;
  city: string;
  images: string[];
  amenities: string[];
};

// User input never becomes SQL text: `sort` is looked up in this fixed map (Zod already limited it
// to these keys). Every order ends with the id, so two venues with the same price always come in
// the same order and a venue can't appear on page 1 AND page 2.
const ORDER_BY_SQL: Record<VenueSort, Prisma.Sql> = {
  newest: Prisma.sql`v.created_at DESC, v.id`,
  'price-asc': Prisma.sql`"startingPricePaisa" ASC NULLS LAST, v.id`,
  'price-desc': Prisma.sql`"startingPricePaisa" DESC NULLS LAST, v.id`,
  name: Prisma.sql`v.name ASC, v.id`,
  // Plain average, then the number of reviews: at 4.8 the venue with 40 reviews beats the one with
  // 2. Unrated venues last. (A weighted "Bayesian" average was considered; see LEARNING notes.)
  rating: Prisma.sql`"averageRating" DESC NULLS LAST, "reviewCount" DESC, v.id`,
};

/** In ILIKE, % and _ are wildcards: escape them so searching "50%" matches the text "50%". */
function escapeLikePattern(text: string): string {
  return text.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/**
 * Public venue list with search, filters, sorting and pagination.
 *
 * Raw SQL (still parameterised through Prisma.sql, so no injection) because the starting price is
 * an aggregate over courts and pricing rules, and Prisma's query API can't filter or sort by an
 * aggregate of a nested relation. The alternative was a stored `startingPricePaisa` column on
 * Venue, but every schedule edit and court (de)activation would then have to keep it in sync.
 */
export async function listPublicVenues(query: ListPublicVenuesQuery) {
  const venueConditions = [PUBLIC_VENUE_SQL];
  if (query.area) venueConditions.push(Prisma.sql`v.area = ${query.area}`);
  if (query.search) {
    const pattern = `%${escapeLikePattern(query.search)}%`;
    venueConditions.push(
      Prisma.sql`(v.name ILIKE ${pattern} OR v.area ILIKE ${pattern} OR v.address ILIKE ${pattern})`,
    );
  }

  // The price filters apply to the computed starting price, so they go on the outer query.
  // A venue without any price yet never matches a price filter.
  const priceConditions = [Prisma.sql`TRUE`];
  if (query.minPrice !== undefined) {
    priceConditions.push(Prisma.sql`"startingPricePaisa" >= ${query.minPrice}`);
  }
  if (query.maxPrice !== undefined) {
    priceConditions.push(Prisma.sql`"startingPricePaisa" <= ${query.maxPrice}`);
  }

  const matchingVenues = Prisma.sql`
    SELECT * FROM (
      SELECT v.id, v.name, v.slug, v.area, v.city, v.images, v.amenities, v.created_at,
             ${VENUE_STATS_COLUMNS}
        FROM venues v
       WHERE ${Prisma.join(venueConditions, ' AND ')}
    ) v
    WHERE ${Prisma.join(priceConditions, ' AND ')}`;

  const offset = (query.page - 1) * query.limit;
  const [rows, countRows] = await Promise.all([
    prisma.$queryRaw<(PublicVenueSummary & { created_at: Date })[]>`
      ${matchingVenues}
      ORDER BY ${ORDER_BY_SQL[query.sort]}
      LIMIT ${query.limit} OFFSET ${offset}`,
    prisma.$queryRaw<{ total: number }[]>`SELECT COUNT(*)::int AS total FROM (${matchingVenues}) m`,
  ]);

  const total = countRows[0]?.total ?? 0;

  // created_at was only selected for sorting; the card doesn't need it.
  const venues: PublicVenueSummary[] = rows.map(({ created_at: _createdAt, ...venue }) => venue);
  return {
    venues,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

/**
 * One public venue by slug, with its active courts. Hidden venues (pending, rejected, switched off)
 * answer 404, not 403: to the public they simply don't exist, and a 403 would confirm the slug.
 */
export async function getPublicVenueBySlug(slug: string) {
  const venue = await prisma.venue.findFirst({
    where: { slug, ...PUBLIC_VENUE_WHERE },
    // An explicit list, so internal fields (ownerId, status, isActive) never reach the public.
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      area: true,
      city: true,
      address: true,
      lat: true,
      lng: true,
      phone: true,
      images: true,
      amenities: true,
      courts: {
        where: { isActive: true },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          type: true,
          surface: true,
          slotDurationMinutes: true,
          pricingRules: { select: { pricePaisa: true } },
        },
      },
    },
  });
  if (!venue) {
    throw new AppError(404, 'Venue not found', 'NOT_FOUND');
  }

  // Exactly one row: the venue was just found.
  const [stats] = await prisma.$queryRaw<[VenueStats]>`
    SELECT ${VENUE_STATS_COLUMNS} FROM venues v WHERE v.id = ${venue.id}::uuid`;

  const courts = venue.courts.map(({ pricingRules, ...court }) => ({
    ...court,
    startingPricePaisa: minOrNull(pricingRules.map((rule) => rule.pricePaisa)),
  }));
  return { ...venue, ...stats, courts };
}

/** The id of a publicly visible venue, for things listed under its slug (reviews). 404 if hidden. */
export async function getPublicVenueIdBySlug(slug: string): Promise<string> {
  const venue = await prisma.venue.findFirst({
    where: { slug, ...PUBLIC_VENUE_WHERE },
    select: { id: true },
  });
  if (!venue) {
    throw new AppError(404, 'Venue not found', 'NOT_FOUND');
  }
  return venue.id;
}

function minOrNull(values: number[]): number | null {
  return values.length > 0 ? Math.min(...values) : null;
}
