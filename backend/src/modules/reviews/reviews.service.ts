import type { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { prisma } from '../../lib/prisma.js';
import { isUniqueConstraintError } from '../../lib/prisma-errors.js';
import { getOwnedBookingOrThrow } from '../bookings/bookings.service.js';
import { getOwnedVenueOrThrow, getPublicVenueIdBySlug } from '../venues/venues.service.js';
import { checkReviewEligibility } from './review-eligibility.js';
import {
  MAX_RATING,
  MIN_RATING,
  type CreateReviewInput,
  type ListReviewsQuery,
  type ReplyToReviewInput,
} from './reviews.schema.js';

const reviewInclude = {
  user: { select: { name: true } },
  booking: { select: { startsAt: true, court: { select: { name: true } } } },
} satisfies Prisma.ReviewInclude;

type ReviewWithAuthor = Prisma.ReviewGetPayload<{ include: typeof reviewInclude }>;

/** Reviews anyone but an admin may see: not removed by moderation. */
export const VISIBLE_REVIEW_WHERE = { removedAt: null } satisfies Prisma.ReviewWhereInput;

/**
 * "Sita Sharma" → "Sita S.": enough to feel like a real person, without putting a player's full
 * name on a public page.
 */
export function toReviewerName(fullName: string): string {
  const [first = '', ...rest] = fullName.trim().split(/\s+/);
  const lastInitial = rest.at(-1)?.[0];
  return lastInitial ? `${first} ${lastInitial.toUpperCase()}.` : first;
}

/**
 * What the public (and the owner) sees of a review. `playedAt` + `courtName` show it's verified:
 * every review comes from a real, completed booking. No user id or booking id leaves the API.
 */
function toReviewView(review: ReviewWithAuthor) {
  return {
    id: review.id,
    rating: review.rating,
    comment: review.comment,
    authorName: toReviewerName(review.user.name),
    playedAt: review.booking.startsAt,
    courtName: review.booking.court.name,
    ownerReply: review.ownerReply,
    ownerRepliedAt: review.ownerRepliedAt,
    createdAt: review.createdAt,
  };
}

export type ReviewView = ReturnType<typeof toReviewView>;

/**
 * A player reviews the venue of one of their bookings.
 *   - not their booking            → 403 FORBIDDEN (404 if it doesn't exist)
 *   - not completed / a walk-in    → 403 REVIEW_NOT_ALLOWED
 *   - already reviewed             → 409 ALREADY_REVIEWED
 * The unique index on reviews.booking_id settles a double submit at the same instant: both pass
 * the check, the database accepts only one, the other gets the same 409.
 */
export async function createReview(userId: string, input: CreateReviewInput): Promise<ReviewView> {
  const booking = await getOwnedBookingOrThrow(input.bookingId, userId);
  const check = checkReviewEligibility(booking);
  if (!check.isAllowed) {
    throw new AppError(check.code === 'ALREADY_REVIEWED' ? 409 : 403, check.reason, check.code);
  }

  try {
    const review = await prisma.review.create({
      data: {
        bookingId: booking.id,
        userId,
        venueId: booking.court.venue.id,
        rating: input.rating,
        comment: input.comment,
      },
      include: reviewInclude,
    });
    return toReviewView(review);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError(409, 'You have already reviewed this booking', 'ALREADY_REVIEWED');
    }
    throw error;
  }
}

/** Ownership for reviews: walk up review → venue. 404 if missing, 403 if someone else's venue. */
export async function getOwnedReviewOrThrow(reviewId: string, ownerId: string) {
  const review = await prisma.review.findUnique({
    where: { id: reviewId },
    include: { venue: { select: { ownerId: true } } },
  });
  if (!review) {
    throw new AppError(404, 'Review not found', 'NOT_FOUND');
  }
  if (review.venue.ownerId !== ownerId) {
    throw new AppError(403, 'You can only reply to reviews of your own venues', 'FORBIDDEN');
  }
  // A removed review is gone for the owner too: no replying to something nobody can see.
  if (review.removedAt) {
    throw new AppError(404, 'Review not found', 'NOT_FOUND');
  }
  return review;
}

/** The owner's public answer. PUT semantics: replying again replaces it (and is idempotent). */
export async function replyToReview(
  reviewId: string,
  ownerId: string,
  input: ReplyToReviewInput,
  now = new Date(),
): Promise<ReviewView> {
  const existing = await getOwnedReviewOrThrow(reviewId, ownerId);
  const isUnchanged = existing.ownerReply === input.reply;
  const review = await prisma.review.update({
    where: { id: reviewId },
    // The same text again keeps the original timestamp, so a retried request changes nothing.
    data: isUnchanged ? {} : { ownerReply: input.reply, ownerRepliedAt: now },
    include: reviewInclude,
  });
  return toReviewView(review);
}

/** How many reviews gave each star: { 1: 0, 2: 1, 3: 0, 4: 5, 5: 9 }. Every key is present. */
async function getRatingCounts(venueId: string): Promise<Record<number, number>> {
  const groups = await prisma.review.groupBy({
    by: ['rating'],
    where: { venueId, ...VISIBLE_REVIEW_WHERE },
    _count: { _all: true },
  });
  const counts: Record<number, number> = {};
  for (let rating = MIN_RATING; rating <= MAX_RATING; rating++) counts[rating] = 0;
  for (const group of groups) counts[group.rating] = group._count._all;
  return counts;
}

/** A page of one venue's visible reviews (newest first), with the star breakdown. */
async function listVenueReviews(venueId: string, query: ListReviewsQuery) {
  const where = { venueId, ...VISIBLE_REVIEW_WHERE };
  const [reviews, total, ratingCounts] = await Promise.all([
    prisma.review.findMany({
      where,
      include: reviewInclude,
      // id as a tie-breaker, so two reviews with the same timestamp never swap between pages.
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    prisma.review.count({ where }),
    getRatingCounts(venueId),
  ]);
  return {
    reviews: reviews.map(toReviewView),
    ratingCounts,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

/** Public: reviews of a publicly visible venue. Hidden venues answer 404, like the venue itself. */
export async function listPublicVenueReviews(slug: string, query: ListReviewsQuery) {
  return listVenueReviews(await getPublicVenueIdBySlug(slug), query);
}

/** Owner: reviews of one of their venues, whatever its status, to read and reply to. */
export async function listMyVenueReviews(
  venueId: string,
  ownerId: string,
  query: ListReviewsQuery,
) {
  await getOwnedVenueOrThrow(venueId, ownerId);
  return listVenueReviews(venueId, query);
}
