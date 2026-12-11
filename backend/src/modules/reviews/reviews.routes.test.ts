import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { app } from '../../app.js';
import { BookingSource, BookingStatus, VenueStatus } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';
import {
  BOOKABLE_COURT_PRICE_PAISA,
  createBookableTestCourt,
  createTestUser,
} from '../../test/helpers.js';
import { toReviewerName } from './reviews.service.js';

const HOUR_MS = 60 * 60_000;
const MISSING_ID = '00000000-0000-4000-8000-000000000000';

let owner: Awaited<ReturnType<typeof createTestUser>>;
let player: Awaited<ReturnType<typeof createTestUser>>;
let venue: Awaited<ReturnType<typeof createBookableTestCourt>>['venue'];
let courtId: string;
let hoursAgo = 48;

beforeEach(async () => {
  owner = await createTestUser('OWNER');
  player = await createTestUser('PLAYER');
  await prisma.user.update({ where: { id: player.user.id }, data: { name: 'Sita Kumari Sharma' } });
  ({ venue } = await createBookableTestCourt(owner.user.id));
  courtId = venue.courts[0]!.id;
  hoursAgo = 48;
});

/** A past booking (each call one hour earlier than the last, so they never overlap). */
function insertPastBooking(
  status: BookingStatus,
  options: { userId?: string | null; source?: BookingSource } = {},
) {
  hoursAgo += 1;
  const startsAt = new Date(Date.now() - hoursAgo * HOUR_MS);
  return prisma.booking.create({
    data: {
      courtId,
      userId: options.userId === undefined ? player.user.id : options.userId,
      source: options.source ?? BookingSource.ONLINE,
      startsAt,
      endsAt: new Date(startsAt.getTime() + HOUR_MS),
      pricePaisa: BOOKABLE_COURT_PRICE_PAISA,
      status,
    },
  });
}

function postReview(body: Record<string, unknown>, authHeader = player.authHeader) {
  return request(app).post('/api/reviews').set('Authorization', authHeader).send(body);
}

describe('POST /api/reviews', () => {
  it('creates a review for a completed booking, shown with a short author name', async () => {
    const booking = await insertPastBooking(BookingStatus.COMPLETED);
    const res = await postReview({ bookingId: booking.id, rating: 4, comment: '  Good turf  ' });

    expect(res.status).toBe(201);
    expect(res.body.data.review).toMatchObject({
      rating: 4,
      comment: 'Good turf',
      authorName: 'Sita S.',
      courtName: 'Court 1',
      ownerReply: null,
    });
    expect(res.body.data.review).not.toHaveProperty('userId');
  });

  it('returns 403 without a completed booking (the acceptance criterion)', async () => {
    for (const status of [
      BookingStatus.CONFIRMED,
      BookingStatus.NO_SHOW,
      BookingStatus.CANCELLED,
      BookingStatus.EXPIRED,
    ]) {
      const booking = await insertPastBooking(status);
      const res = await postReview({ bookingId: booking.id, rating: 5 });
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('REVIEW_NOT_ALLOWED');
    }
  });

  it("returns 403 for someone else's booking and 404 for a missing one", async () => {
    const otherPlayer = await createTestUser('PLAYER');
    const booking = await insertPastBooking(BookingStatus.COMPLETED, {
      userId: otherPlayer.user.id,
    });
    expect((await postReview({ bookingId: booking.id, rating: 5 })).status).toBe(403);
    expect((await postReview({ bookingId: MISSING_ID, rating: 5 })).status).toBe(404);
  });

  it('allows one review per booking, also when two arrive at once', async () => {
    const booking = await insertPastBooking(BookingStatus.COMPLETED);
    const results = await Promise.all([
      postReview({ bookingId: booking.id, rating: 5 }),
      postReview({ bookingId: booking.id, rating: 4 }),
    ]);
    expect(results.map((res) => res.status).sort()).toEqual([201, 409]);
    expect((await postReview({ bookingId: booking.id, rating: 3 })).body.error.code).toBe(
      'ALREADY_REVIEWED',
    );
    expect(await prisma.review.count({ where: { bookingId: booking.id } })).toBe(1);
  });

  it('validates the rating and is for players only', async () => {
    const booking = await insertPastBooking(BookingStatus.COMPLETED);
    for (const rating of [0, 6, 4.5, '5']) {
      expect((await postReview({ bookingId: booking.id, rating })).status).toBe(400);
    }
    expect((await postReview({ bookingId: booking.id, rating: 5 }, owner.authHeader)).status).toBe(
      403,
    );
  });

  it('the database itself refuses a rating outside 1–5', async () => {
    const booking = await insertPastBooking(BookingStatus.COMPLETED);
    await expect(
      prisma.review.create({
        data: { bookingId: booking.id, userId: player.user.id, venueId: venue.id, rating: 7 },
      }),
    ).rejects.toThrow();
  });
});

describe('canReview on My bookings', () => {
  it('is true only for a completed booking that has no review yet', async () => {
    const completed = await insertPastBooking(BookingStatus.COMPLETED);
    const confirmed = await insertPastBooking(BookingStatus.CONFIRMED);
    const flagsById = async () => {
      const res = await request(app)
        .get('/api/me/bookings')
        .set('Authorization', player.authHeader);
      const past = res.body.data.past as { id: string; canReview: boolean; review: unknown }[];
      return Object.fromEntries(
        past.map((b) => [b.id, { canReview: b.canReview, review: b.review }]),
      );
    };

    expect((await flagsById())[completed.id]).toEqual({ canReview: true, review: null });
    expect((await flagsById())[confirmed.id]!.canReview).toBe(false);

    await postReview({ bookingId: completed.id, rating: 5 });
    expect((await flagsById())[completed.id]).toMatchObject({
      canReview: false,
      review: { rating: 5 },
    });
  });
});

describe('GET /api/venues/:slug/reviews', () => {
  it('lists reviews newest first, with the star breakdown and pagination', async () => {
    for (const rating of [5, 4, 5]) {
      const booking = await insertPastBooking(BookingStatus.COMPLETED);
      await postReview({ bookingId: booking.id, rating });
    }
    const res = await request(app)
      .get(`/api/venues/${venue.slug}/reviews`)
      .query({ page: 1, limit: 2 });

    expect(res.status).toBe(200);
    expect(res.body.data.reviews.map((review: { rating: number }) => review.rating)).toEqual([
      5, 4,
    ]);
    expect(res.body.data.ratingCounts).toEqual({ 1: 0, 2: 0, 3: 0, 4: 1, 5: 2 });
    expect(res.body.data.pagination).toEqual({ page: 1, limit: 2, total: 3, totalPages: 2 });
  });

  it('answers 404 for a hidden venue', async () => {
    await prisma.venue.update({
      where: { id: venue.id },
      data: { status: VenueStatus.PENDING_APPROVAL },
    });
    expect((await request(app).get(`/api/venues/${venue.slug}/reviews`)).status).toBe(404);
  });
});

describe('venue rating on the list and detail page', () => {
  it('shows the average and count, and sorts by rating', async () => {
    for (const rating of [5, 4]) {
      const booking = await insertPastBooking(BookingStatus.COMPLETED);
      await postReview({ bookingId: booking.id, rating });
    }
    const detail = await request(app).get(`/api/venues/${venue.slug}`);
    expect(detail.body.data.venue).toMatchObject({ averageRating: 4.5, reviewCount: 2 });

    // A second, unrated venue sorts after the rated one.
    const { venue: unrated } = await createBookableTestCourt(owner.user.id);
    const list = await request(app).get('/api/venues').query({ sort: 'rating' });
    const ids = list.body.data.venues.map((v: { id: string }) => v.id);
    expect(ids.indexOf(venue.id)).toBeLessThan(ids.indexOf(unrated.id));
  });
});

describe('owner replies', () => {
  async function createReviewId() {
    const booking = await insertPastBooking(BookingStatus.COMPLETED);
    return (await postReview({ bookingId: booking.id, rating: 3 })).body.data.review.id as string;
  }

  function putReply(reviewId: string, reply: string, authHeader = owner.authHeader) {
    return request(app)
      .put(`/api/reviews/${reviewId}/reply`)
      .set('Authorization', authHeader)
      .send({ reply });
  }

  it('lets the owner reply, and replace the reply', async () => {
    const reviewId = await createReviewId();
    const first = await putReply(reviewId, 'Thanks! We are re-laying the turf next month.');
    expect(first.status).toBe(200);
    expect(first.body.data.review.ownerReply).toBe('Thanks! We are re-laying the turf next month.');
    expect(first.body.data.review.ownerRepliedAt).not.toBeNull();

    const second = await putReply(reviewId, 'Update: new turf is in.');
    expect(second.body.data.review.ownerReply).toBe('Update: new turf is in.');

    const publicList = await request(app).get(`/api/venues/${venue.slug}/reviews`);
    expect(publicList.body.data.reviews[0].ownerReply).toBe('Update: new turf is in.');
  });

  it('refuses other owners, players, empty replies and missing reviews', async () => {
    const reviewId = await createReviewId();
    const otherOwner = await createTestUser('OWNER');
    expect((await putReply(reviewId, 'Hi', otherOwner.authHeader)).status).toBe(403);
    expect((await putReply(reviewId, 'Hi', player.authHeader)).status).toBe(403);
    expect((await putReply(reviewId, '   ')).status).toBe(400);
    expect((await putReply(MISSING_ID, 'Hi')).status).toBe(404);
  });

  it("lists a venue's reviews for its owner only, even while it's hidden", async () => {
    await createReviewId();
    await prisma.venue.update({ where: { id: venue.id }, data: { isActive: false } });
    const listAs = (authHeader: string) =>
      request(app).get(`/api/me/venues/${venue.id}/reviews`).set('Authorization', authHeader);

    const res = await listAs(owner.authHeader);
    expect(res.status).toBe(200);
    expect(res.body.data.reviews).toHaveLength(1);
    expect((await listAs((await createTestUser('OWNER')).authHeader)).status).toBe(403);
  });
});

describe('toReviewerName', () => {
  it('keeps the first name and the last initial', () => {
    expect(toReviewerName('Sita Kumari Sharma')).toBe('Sita S.');
    expect(toReviewerName('  ram  ')).toBe('ram');
  });
});
