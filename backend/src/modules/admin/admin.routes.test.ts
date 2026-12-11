import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { app } from '../../app.js';
import {
  BookingSource,
  BookingStatus,
  PaymentStatus,
  VenueStatus,
} from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';
import {
  BOOKABLE_COURT_PRICE_PAISA,
  createBookableTestCourt,
  createPublicTestVenue,
  createTestUser,
} from '../../test/helpers.js';

// The mailer is a stand-in, so the tests see which emails went out and nothing leaves the machine.
const mocks = vi.hoisted(() => ({ sendEmail: vi.fn() }));
vi.mock('../../lib/mailer.js', () => ({ sendEmail: mocks.sendEmail }));

const HOUR_MS = 60 * 60_000;
const MISSING_ID = '00000000-0000-4000-8000-000000000000';

let admin: Awaited<ReturnType<typeof createTestUser>>;
let owner: Awaited<ReturnType<typeof createTestUser>>;
let player: Awaited<ReturnType<typeof createTestUser>>;

beforeEach(async () => {
  admin = await createTestUser('ADMIN');
  owner = await createTestUser('OWNER');
  player = await createTestUser('PLAYER');
  mocks.sendEmail.mockReset().mockResolvedValue(undefined);
});

const asAdmin = {
  get: (url: string) => request(app).get(url).set('Authorization', admin.authHeader),
  post: (url: string, body: Record<string, unknown> = {}) =>
    request(app).post(url).set('Authorization', admin.authHeader).send(body),
};

/** Email subjects sent so far, once the fire-and-forget sends have had a moment to run. */
async function sentSubjects(expectedCount: number): Promise<string[]> {
  await vi.waitFor(() => expect(mocks.sendEmail).toHaveBeenCalledTimes(expectedCount));
  return mocks.sendEmail.mock.calls.map(([message]) => (message as { subject: string }).subject);
}

describe('admin access', () => {
  it('is ADMIN-only: 401 without a token, 403 for owners and players', async () => {
    expect((await request(app).get('/api/admin/stats')).status).toBe(401);
    for (const user of [owner, player]) {
      const res = await request(app).get('/api/admin/venues').set('Authorization', user.authHeader);
      expect(res.status).toBe(403);
    }
  });
});

describe('venue approval', () => {
  it('approving a pending venue makes it public immediately and emails the owner', async () => {
    const venue = await createPublicTestVenue(owner.user.id, {
      status: VenueStatus.PENDING_APPROVAL,
    });
    expect((await request(app).get(`/api/venues/${venue.slug}`)).status).toBe(404);

    const res = await asAdmin.post(`/api/admin/venues/${venue.id}/approve`);
    expect(res.status).toBe(200);
    expect(res.body.data.venue).toMatchObject({ status: 'APPROVED', rejectionReason: null });

    // The acceptance criterion: visible to the public on the very next request.
    expect((await request(app).get(`/api/venues/${venue.slug}`)).status).toBe(200);
    const list = await request(app).get('/api/venues');
    expect(list.body.data.venues.map((v: { id: string }) => v.id)).toContain(venue.id);

    expect(await sentSubjects(1)).toEqual([`Your venue is live: ${venue.name}`]);
  });

  it('lists the pending queue oldest first, with the owner', async () => {
    const newer = await createPublicTestVenue(owner.user.id, {
      status: VenueStatus.PENDING_APPROVAL,
      createdAt: new Date(Date.now() - HOUR_MS),
    });
    const older = await createPublicTestVenue(owner.user.id, {
      status: VenueStatus.PENDING_APPROVAL,
      createdAt: new Date(Date.now() - 2 * HOUR_MS),
    });
    await createPublicTestVenue(owner.user.id); // approved: not in the queue

    const res = await asAdmin.get('/api/admin/venues?status=PENDING_APPROVAL');
    expect(res.status).toBe(200);
    expect(res.body.data.venues.map((v: { id: string }) => v.id)).toEqual([older.id, newer.id]);
    expect(res.body.data.venues[0].owner.email).toBe(owner.user.email);
    expect(res.body.data.pagination.total).toBe(2);
  });

  it('a second approve changes nothing and sends no second email', async () => {
    const venue = await createPublicTestVenue(owner.user.id, {
      status: VenueStatus.PENDING_APPROVAL,
    });
    await asAdmin.post(`/api/admin/venues/${venue.id}/approve`);
    const again = await asAdmin.post(`/api/admin/venues/${venue.id}/approve`);
    expect(again.status).toBe(200);
    expect(await sentSubjects(1)).toHaveLength(1);
  });

  it('rejecting needs a reason, hides an approved venue, and tells the owner why', async () => {
    const venue = await createPublicTestVenue(owner.user.id);

    const noReason = await asAdmin.post(`/api/admin/venues/${venue.id}/reject`, { reason: ' ' });
    expect(noReason.status).toBe(400);

    const reason = 'Photos show a different venue. Please upload your own.';
    const res = await asAdmin.post(`/api/admin/venues/${venue.id}/reject`, { reason });
    expect(res.status).toBe(200);
    expect(res.body.data.venue).toMatchObject({ status: 'REJECTED', rejectionReason: reason });
    expect((await request(app).get(`/api/venues/${venue.slug}`)).status).toBe(404);

    const mine = await request(app).get('/api/me/venues').set('Authorization', owner.authHeader);
    expect(mine.body.data.venues[0]).toMatchObject({ status: 'REJECTED', rejectionReason: reason });

    await sentSubjects(1);
    const [message] = mocks.sendEmail.mock.calls[0] as [{ to: string; text: string }];
    expect(message.to).toBe(owner.user.email);
    expect(message.text).toContain(reason);
  });

  it('returns 404 for a missing venue', async () => {
    expect((await asAdmin.post(`/api/admin/venues/${MISSING_ID}/approve`)).status).toBe(404);
  });
});

describe('POST /api/venues/:venueId/resubmit (owner)', () => {
  it('sends a rejected venue back to the queue, keeping the reason; approval clears it', async () => {
    const venue = await createPublicTestVenue(owner.user.id, { status: VenueStatus.REJECTED });
    await prisma.venue.update({ where: { id: venue.id }, data: { rejectionReason: 'No photos' } });

    const res = await request(app)
      .post(`/api/venues/${venue.id}/resubmit`)
      .set('Authorization', owner.authHeader);
    expect(res.status).toBe(200);
    expect(res.body.data.venue).toMatchObject({
      status: 'PENDING_APPROVAL',
      rejectionReason: 'No photos',
    });

    const approved = await asAdmin.post(`/api/admin/venues/${venue.id}/approve`);
    expect(approved.body.data.venue.rejectionReason).toBeNull();
  });

  it('refuses an approved venue (409) and another owner (403)', async () => {
    const venue = await createPublicTestVenue(owner.user.id);
    const res = await request(app)
      .post(`/api/venues/${venue.id}/resubmit`)
      .set('Authorization', owner.authHeader);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('VENUE_NOT_REJECTED');

    const otherOwner = await createTestUser('OWNER');
    const other = await request(app)
      .post(`/api/venues/${venue.id}/resubmit`)
      .set('Authorization', otherOwner.authHeader);
    expect(other.status).toBe(403);
  });
});

describe('user deactivation', () => {
  const credentials = { email: 'ram@example.com', password: 'a-long-password' };

  /** A real account (bcrypt hash) that is logged in, with its refresh cookie. */
  async function registerAndLogin() {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...credentials, name: 'Ram Thapa', phone: '9812345678', role: 'PLAYER' });
    expect(res.status).toBe(201);
    const setCookie = res.headers['set-cookie'] as unknown as string[];
    const cookie = setCookie.find((value) => value.startsWith('refreshToken='))!.split(';')[0]!;
    return { userId: res.body.data.user.id as string, cookie };
  }

  it('blocks login and refresh, and reactivating lets them log in again', async () => {
    const { userId, cookie } = await registerAndLogin();

    const res = await asAdmin.post(`/api/admin/users/${userId}/deactivate`);
    expect(res.status).toBe(200);
    expect(res.body.data.user.deactivatedAt).not.toBeNull();
    expect(res.body.data.user).not.toHaveProperty('passwordHash');

    const refresh = await request(app).post('/api/auth/refresh').set('Cookie', cookie);
    expect(refresh.status).toBe(401);

    const login = await request(app).post('/api/auth/login').send(credentials);
    expect(login.status).toBe(403);
    expect(login.body.error.code).toBe('ACCOUNT_DEACTIVATED');

    // A wrong password still gets the generic answer: deactivation isn't revealed to strangers.
    const wrong = await request(app)
      .post('/api/auth/login')
      .send({ ...credentials, password: 'not-the-password' });
    expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');

    await asAdmin.post(`/api/admin/users/${userId}/reactivate`);
    expect((await request(app).post('/api/auth/login').send(credentials)).status).toBe(200);
  });

  it('GET /api/auth/me answers 401 for a deactivated user', async () => {
    await asAdmin.post(`/api/admin/users/${player.user.id}/deactivate`);
    const me = await request(app).get('/api/auth/me').set('Authorization', player.authHeader);
    expect(me.status).toBe(401);
    expect(me.body.error.code).toBe('ACCOUNT_DEACTIVATED');
  });

  it('refuses to deactivate an admin, including yourself', async () => {
    const res = await asAdmin.post(`/api/admin/users/${admin.user.id}/deactivate`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CANNOT_CHANGE_ADMIN');
  });

  it('lists users filtered by role, state and search', async () => {
    await asAdmin.post(`/api/admin/users/${player.user.id}/deactivate`);

    const owners = await asAdmin.get('/api/admin/users?role=OWNER');
    expect(owners.body.data.users.map((u: { id: string }) => u.id)).toEqual([owner.user.id]);

    const deactivated = await asAdmin.get('/api/admin/users?state=deactivated');
    expect(deactivated.body.data.users.map((u: { id: string }) => u.id)).toEqual([player.user.id]);

    const search = await asAdmin.get(`/api/admin/users?search=${owner.user.email.toUpperCase()}`);
    expect(search.body.data.users).toHaveLength(1);
  });
});

describe('review moderation', () => {
  async function createReview(rating: number, venueId: string, courtId: string, hoursAgo: number) {
    const startsAt = new Date(Date.now() - hoursAgo * HOUR_MS);
    const booking = await prisma.booking.create({
      data: {
        courtId,
        userId: player.user.id,
        startsAt,
        endsAt: new Date(startsAt.getTime() + HOUR_MS),
        pricePaisa: BOOKABLE_COURT_PRICE_PAISA,
        status: BookingStatus.COMPLETED,
      },
    });
    return prisma.review.create({
      data: { bookingId: booking.id, userId: player.user.id, venueId, rating, comment: 'x' },
    });
  }

  it('removing hides the review from the venue page and its rating; restoring brings it back', async () => {
    const { venue, court } = await createBookableTestCourt(owner.user.id);
    const abusive = await createReview(1, venue.id, court.id, 48);
    await createReview(5, venue.id, court.id, 72);

    const res = await asAdmin.post(`/api/admin/reviews/${abusive.id}/remove`, {
      reason: 'Insults the staff',
    });
    expect(res.status).toBe(200);
    expect(res.body.data.review).toMatchObject({ removalReason: 'Insults the staff' });
    expect(res.body.data.review.user.email).toBe(player.user.email);

    const reviews = await request(app).get(`/api/venues/${venue.slug}/reviews`);
    expect(reviews.body.data.reviews).toHaveLength(1);
    expect(reviews.body.data.ratingCounts['1']).toBe(0);
    const page = await request(app).get(`/api/venues/${venue.slug}`);
    expect(page.body.data.venue).toMatchObject({ averageRating: 5, reviewCount: 1 });

    const ownerList = await request(app)
      .get(`/api/me/venues/${venue.id}/reviews`)
      .set('Authorization', owner.authHeader);
    expect(ownerList.body.data.reviews).toHaveLength(1);
    const reply = await request(app)
      .put(`/api/reviews/${abusive.id}/reply`)
      .set('Authorization', owner.authHeader)
      .send({ reply: 'Sorry' });
    expect(reply.status).toBe(404);

    // The booking still counts as reviewed: no posting the same review again.
    const again = await request(app)
      .post('/api/reviews')
      .set('Authorization', player.authHeader)
      .send({ bookingId: abusive.bookingId, rating: 1 });
    expect(again.status).toBe(409);

    const removedList = await asAdmin.get('/api/admin/reviews?state=removed');
    expect(removedList.body.data.reviews.map((r: { id: string }) => r.id)).toEqual([abusive.id]);

    await asAdmin.post(`/api/admin/reviews/${abusive.id}/restore`);
    const restored = await request(app).get(`/api/venues/${venue.slug}`);
    expect(restored.body.data.venue).toMatchObject({ averageRating: 3, reviewCount: 2 });
  });

  it('sort=lowest puts 1-star reviews first', async () => {
    const { venue, court } = await createBookableTestCourt(owner.user.id);
    await createReview(5, venue.id, court.id, 48);
    const low = await createReview(1, venue.id, court.id, 72);
    const res = await asAdmin.get('/api/admin/reviews?sort=lowest');
    expect(res.body.data.reviews[0].id).toBe(low.id);
  });

  it('needs a reason to remove', async () => {
    const { venue, court } = await createBookableTestCourt(owner.user.id);
    const review = await createReview(1, venue.id, court.id, 48);
    const res = await asAdmin.post(`/api/admin/reviews/${review.id}/remove`, {});
    expect(res.status).toBe(400);
  });
});

describe('refunds', () => {
  async function createPayment(status: PaymentStatus, pidx: string) {
    const { court } = await createBookableTestCourt(owner.user.id);
    const startsAt = new Date(Date.now() + 48 * HOUR_MS);
    const booking = await prisma.booking.create({
      data: {
        courtId: court.id,
        userId: player.user.id,
        startsAt,
        endsAt: new Date(startsAt.getTime() + HOUR_MS),
        pricePaisa: BOOKABLE_COURT_PRICE_PAISA,
        status: BookingStatus.CANCELLED,
      },
    });
    return prisma.payment.create({
      data: { bookingId: booking.id, pidx, amountPaisa: BOOKABLE_COURT_PRICE_PAISA, status },
    });
  }

  it('lists refunds owed and marks one refunded (idempotently)', async () => {
    const owed = await createPayment(PaymentStatus.REFUND_REQUIRED, 'pidx-owed');
    await createPayment(PaymentStatus.COMPLETED, 'pidx-paid');

    const list = await asAdmin.get('/api/admin/payments');
    expect(list.body.data.payments.map((p: { id: string }) => p.id)).toEqual([owed.id]);
    expect(list.body.data.payments[0].booking.user.email).toBe(player.user.email);
    expect(list.body.data.payments[0]).not.toHaveProperty('rawResponse');

    const res = await asAdmin.post(`/api/admin/payments/${owed.id}/mark-refunded`);
    expect(res.status).toBe(200);
    expect(res.body.data.payment.status).toBe('REFUNDED');
    expect(res.body.data.payment.refundedAt).not.toBeNull();

    const again = await asAdmin.post(`/api/admin/payments/${owed.id}/mark-refunded`);
    expect(again.status).toBe(200);
    expect(again.body.data.payment.refundedAt).toBe(res.body.data.payment.refundedAt);

    expect((await asAdmin.get('/api/admin/payments')).body.data.payments).toHaveLength(0);
  });

  it('refuses a payment that is not owed a refund (409)', async () => {
    const paid = await createPayment(PaymentStatus.COMPLETED, 'pidx-paid');
    const res = await asAdmin.post(`/api/admin/payments/${paid.id}/mark-refunded`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PAYMENT_NOT_REFUNDABLE');
  });
});

describe('GET /api/admin/stats', () => {
  it('counts users, venues, bookings, revenue by source, refunds owed and removed reviews', async () => {
    const { court } = await createBookableTestCourt(owner.user.id);
    await createPublicTestVenue(owner.user.id, { status: VenueStatus.PENDING_APPROVAL });

    const booking = (status: BookingStatus, source: BookingSource, hoursAgo: number) => {
      const startsAt = new Date(Date.now() - hoursAgo * HOUR_MS);
      return prisma.booking.create({
        data: {
          courtId: court.id,
          userId: source === BookingSource.ONLINE ? player.user.id : null,
          source,
          startsAt,
          endsAt: new Date(startsAt.getTime() + HOUR_MS),
          pricePaisa: BOOKABLE_COURT_PRICE_PAISA,
          status,
        },
      });
    };
    await booking(BookingStatus.COMPLETED, BookingSource.ONLINE, 48);
    await booking(BookingStatus.NO_SHOW, BookingSource.WALK_IN, 50); // counted, earns nothing
    await booking(BookingStatus.COMPLETED, BookingSource.WALK_IN, 52);
    await booking(BookingStatus.CANCELLED, BookingSource.ONLINE, 54); // not counted
    await booking(BookingStatus.COMPLETED, BookingSource.ONLINE, 40 * 24); // too old for "recent"

    const res = await asAdmin.get('/api/admin/stats');
    expect(res.status).toBe(200);
    expect(res.body.data.stats).toEqual({
      windowDays: 30,
      users: { players: 1, owners: 1, deactivated: 0 },
      venues: { pendingApproval: 1, approved: 1, rejected: 0 },
      bookings: { recent: 3, allTime: 4 },
      revenuePaisa: {
        recent: { online: BOOKABLE_COURT_PRICE_PAISA, walkIn: BOOKABLE_COURT_PRICE_PAISA },
        allTime: { online: 2 * BOOKABLE_COURT_PRICE_PAISA, walkIn: BOOKABLE_COURT_PRICE_PAISA },
      },
      refundsOwed: { count: 0, amountPaisa: 0 },
      reviewsRemoved: 0,
    });
  });
});
