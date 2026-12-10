import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { app } from '../../app.js';
import { BookingStatus } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';
import { addDays, getKathmanduDate, kathmanduDateTimeToUtc } from '../../lib/time.js';
import {
  BOOKABLE_COURT_PRICE_PAISA,
  createBookableTestCourt,
  createTestUser,
} from '../../test/helpers.js';
import { createBooking } from './bookings.service.js';

const MISSING_ID = '00000000-0000-4000-8000-000000000000';
const HOUR_MS = 60 * 60_000;

// Tomorrow is always inside the booking window and has no PAST slots, whatever time tests run.
const tomorrow = addDays(getKathmanduDate(new Date()), 1);

/** Kathmandu "HH:00" tomorrow → UTC. */
function tomorrowAt(hour: number): Date {
  return kathmanduDateTimeToUtc(tomorrow, hour * 60);
}

let courtId: string;
let venueId: string;
let player: Awaited<ReturnType<typeof createTestUser>>;

beforeEach(async () => {
  const owner = await createTestUser('OWNER');
  player = await createTestUser('PLAYER');
  const bookable = await createBookableTestCourt(owner.user.id);
  courtId = bookable.court.id;
  venueId = bookable.venue.id;
});

function postBooking(authHeader: string, body: Record<string, unknown>) {
  return request(app).post('/api/bookings').set('Authorization', authHeader).send(body);
}

function holdAt(hour: number, authHeader = player.authHeader) {
  return postBooking(authHeader, { courtId, startsAt: tomorrowAt(hour).toISOString() });
}

/** A booking row straight in the DB, for states the API can't create yet (e.g. CONFIRMED). */
function insertBooking(data: {
  startsAt: Date;
  status: BookingStatus;
  holdExpiresAt?: Date | null;
  userId?: string;
  courtId?: string;
}) {
  return prisma.booking.create({
    data: {
      courtId: data.courtId ?? courtId,
      userId: data.userId ?? player.user.id,
      startsAt: data.startsAt,
      endsAt: new Date(data.startsAt.getTime() + HOUR_MS),
      pricePaisa: BOOKABLE_COURT_PRICE_PAISA,
      status: data.status,
      holdExpiresAt: data.holdExpiresAt ?? null,
    },
  });
}

async function slotStatusTomorrowAt(hour: number): Promise<string> {
  const res = await request(app).get(`/api/courts/${courtId}/slots`).query({ date: tomorrow });
  return res.body.data.slots.find(
    (slot: { startsAt: string }) => slot.startsAt === tomorrowAt(hour).toISOString(),
  ).status;
}

describe('POST /api/bookings', () => {
  it('holds the slot for 10 minutes at the server-side price', async () => {
    const before = Date.now();
    // A tampered price and end time are ignored: the server derives both from the schedule.
    const res = await postBooking(player.authHeader, {
      courtId,
      startsAt: tomorrowAt(18).toISOString(),
      pricePaisa: 100,
      endsAt: tomorrowAt(21).toISOString(),
    });

    expect(res.status).toBe(201);
    const { booking } = res.body.data;
    expect(booking).toMatchObject({
      status: 'PENDING',
      source: 'ONLINE',
      pricePaisa: BOOKABLE_COURT_PRICE_PAISA,
      startsAt: tomorrowAt(18).toISOString(),
      endsAt: tomorrowAt(19).toISOString(),
      canCancel: true,
      court: { id: courtId, name: 'Court 1' },
      venue: { id: venueId },
    });
    const holdMs = new Date(booking.holdExpiresAt).getTime() - before;
    expect(holdMs).toBeGreaterThanOrEqual(10 * 60_000);
    expect(holdMs).toBeLessThan(10 * 60_000 + 5_000);
    expect(booking.userId).toBeUndefined(); // the response is about the booking, not the user

    expect(await slotStatusTomorrowAt(18)).toBe('HELD');
  });

  it('accepts the same instant written with a +05:45 offset', async () => {
    const res = await postBooking(player.authHeader, {
      courtId,
      startsAt: `${tomorrow}T18:00:00+05:45`,
    });
    expect(res.status).toBe(201);
    expect(res.body.data.booking.startsAt).toBe(tomorrowAt(18).toISOString());
  });

  it('needs a logged-in player', async () => {
    expect((await request(app).post('/api/bookings').send({})).status).toBe(401);

    const owner = await createTestUser('OWNER');
    const res = await holdAt(18, owner.authHeader);
    expect(res.status).toBe(403);
  });

  it('returns the existing hold when the same player asks again (double click)', async () => {
    const first = await holdAt(18);
    const second = await holdAt(18);

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.data.booking.id).toBe(first.body.data.booking.id);
    expect(await prisma.booking.count()).toBe(1);
  });

  it('refuses a slot someone else holds or has booked', async () => {
    const other = await createTestUser('PLAYER');
    await holdAt(18, other.authHeader);
    await insertBooking({
      startsAt: tomorrowAt(19),
      status: BookingStatus.CONFIRMED,
      userId: other.user.id,
    });

    for (const hour of [18, 19]) {
      const res = await holdAt(hour);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('SLOT_TAKEN');
    }
  });

  it('refuses times that are not a slot, blocked slots and dates outside the window', async () => {
    const offGrid = await postBooking(player.authHeader, {
      courtId,
      startsAt: new Date(tomorrowAt(18).getTime() + 30 * 60_000).toISOString(),
    });
    expect(offGrid.status).toBe(400);
    expect(offGrid.body.error.code).toBe('INVALID_SLOT');

    const afterClosing = await holdAt(22);
    expect(afterClosing.body.error.code).toBe('INVALID_SLOT');

    await prisma.block.create({
      data: { courtId, startsAt: tomorrowAt(12), endsAt: tomorrowAt(13), reason: 'Repairs' },
    });
    const blocked = await holdAt(12);
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('SLOT_UNAVAILABLE');

    const tooFar = await postBooking(player.authHeader, {
      courtId,
      startsAt: kathmanduDateTimeToUtc(addDays(tomorrow, 20), 18 * 60).toISOString(),
    });
    expect(tooFar.status).toBe(400);
    expect(tooFar.body.error.code).toBe('DATE_OUT_OF_RANGE');

    const malformed = await postBooking(player.authHeader, { courtId, startsAt: 'tomorrow 6pm' });
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('refuses a slot that has already started', async () => {
    // Service call with a pinned clock: "now" is tomorrow 18:30, so the 18:00 slot has begun.
    await expect(
      createBooking(
        player.user.id,
        { courtId, startsAt: tomorrowAt(18) },
        new Date(tomorrowAt(18).getTime() + 30 * 60_000),
      ),
    ).rejects.toMatchObject({ statusCode: 400, code: 'SLOT_IN_PAST' });
  });

  it('refuses new bookings on an inactive court or venue', async () => {
    await prisma.court.update({ where: { id: courtId }, data: { isActive: false } });
    expect((await holdAt(18)).status).toBe(404);

    await prisma.court.update({ where: { id: courtId }, data: { isActive: true } });
    await prisma.venue.update({ where: { id: venueId }, data: { isActive: false } });
    expect((await holdAt(18)).status).toBe(404);

    expect(
      (
        await postBooking(player.authHeader, {
          courtId: MISSING_ID,
          startsAt: tomorrowAt(18).toISOString(),
        })
      ).status,
    ).toBe(404);
  });

  it('lets a player hold at most 2 slots at once; lapsed holds do not count', async () => {
    await insertBooking({
      startsAt: tomorrowAt(8),
      status: BookingStatus.PENDING,
      holdExpiresAt: new Date(Date.now() - 1000),
    });
    expect((await holdAt(9)).status).toBe(201);
    const second = await holdAt(10);
    expect(second.status).toBe(201);

    const third = await holdAt(11);
    expect(third.status).toBe(409);
    expect(third.body.error.code).toBe('TOO_MANY_HOLDS');

    await request(app)
      .post(`/api/bookings/${second.body.data.booking.id}/cancel`)
      .set('Authorization', player.authHeader);
    expect((await holdAt(11)).status).toBe(201);
  });

  it('books over a lapsed hold that the job has not expired yet', async () => {
    const other = await createTestUser('PLAYER');
    const lapsed = await insertBooking({
      startsAt: tomorrowAt(18),
      status: BookingStatus.PENDING,
      holdExpiresAt: new Date(Date.now() - 1000),
      userId: other.user.id,
    });

    expect((await holdAt(18)).status).toBe(201);
    const old = await prisma.booking.findUniqueOrThrow({ where: { id: lapsed.id } });
    expect(old.status).toBe('EXPIRED');
  });

  it('lets exactly 1 of 10 simultaneous requests for the same slot win', async () => {
    // Ten DIFFERENT players, so the per-player lock doesn't serialise them: only the exclusion
    // constraint stands between them.
    const players = await Promise.all(Array.from({ length: 10 }, () => createTestUser('PLAYER')));

    const responses = await Promise.all(players.map((p) => holdAt(18, p.authHeader)));

    const statuses = responses.map((res) => res.status).sort();
    expect(statuses).toEqual([201, ...Array(9).fill(409)]);
    for (const res of responses.filter((r) => r.status === 409)) {
      expect(res.body.error.code).toBe('SLOT_TAKEN');
    }
    expect(await prisma.booking.count({ where: { courtId } })).toBe(1);
  });
});

describe('the bookings_no_overlap constraint (database level)', () => {
  it('refuses overlapping live bookings even when the API is bypassed', async () => {
    await insertBooking({ startsAt: tomorrowAt(18), status: BookingStatus.CONFIRMED });

    // Half an hour into the confirmed booking: overlaps.
    await expect(
      insertBooking({
        startsAt: new Date(tomorrowAt(18).getTime() + 30 * 60_000),
        status: BookingStatus.PENDING,
        holdExpiresAt: new Date(Date.now() + 60_000),
      }),
    ).rejects.toThrow(/bookings_no_overlap/);
  });

  it('allows touching bookings, dead bookings and other courts', async () => {
    await insertBooking({ startsAt: tomorrowAt(18), status: BookingStatus.CONFIRMED });

    await insertBooking({ startsAt: tomorrowAt(19), status: BookingStatus.CONFIRMED }); // touches
    await insertBooking({ startsAt: tomorrowAt(18), status: BookingStatus.CANCELLED });
    await insertBooking({ startsAt: tomorrowAt(18), status: BookingStatus.EXPIRED });

    const owner = await createTestUser('OWNER');
    const otherCourt = (await createBookableTestCourt(owner.user.id)).court;
    await insertBooking({
      startsAt: tomorrowAt(18),
      status: BookingStatus.CONFIRMED,
      courtId: otherCourt.id,
    });

    expect(await prisma.booking.count()).toBe(5);
  });
});

describe('GET /api/bookings/:id', () => {
  it('shows a player their own booking only', async () => {
    const { id } = (await holdAt(18)).body.data.booking;

    const own = await request(app)
      .get(`/api/bookings/${id}`)
      .set('Authorization', player.authHeader);
    expect(own.status).toBe(200);
    expect(own.body.data.booking.id).toBe(id);

    const other = await createTestUser('PLAYER');
    const theirs = await request(app)
      .get(`/api/bookings/${id}`)
      .set('Authorization', other.authHeader);
    expect(theirs.status).toBe(403);

    const missing = await request(app)
      .get(`/api/bookings/${MISSING_ID}`)
      .set('Authorization', player.authHeader);
    expect(missing.status).toBe(404);
  });
});

describe('GET /api/me/bookings', () => {
  it('splits bookings into upcoming (soonest first) and past (latest first)', async () => {
    const later = await insertBooking({
      startsAt: tomorrowAt(20),
      status: BookingStatus.CONFIRMED,
    });
    const sooner = (await holdAt(9)).body.data.booking;
    const lapsed = await insertBooking({
      startsAt: tomorrowAt(10),
      status: BookingStatus.PENDING,
      holdExpiresAt: new Date(Date.now() - 1000),
    });
    const played = await insertBooking({
      startsAt: new Date(Date.now() - 48 * HOUR_MS),
      status: BookingStatus.COMPLETED,
    });
    const otherPlayer = await createTestUser('PLAYER');
    await insertBooking({
      startsAt: tomorrowAt(12),
      status: BookingStatus.CONFIRMED,
      userId: otherPlayer.user.id,
    });

    const res = await request(app).get('/api/me/bookings').set('Authorization', player.authHeader);

    expect(res.status).toBe(200);
    const ids = (list: { id: string }[]) => list.map((booking) => booking.id);
    expect(ids(res.body.data.upcoming)).toEqual([sooner.id, later.id]);
    expect(ids(res.body.data.past)).toEqual([lapsed.id, played.id]);
    // Still PENDING in the table, but reported as what it really is now.
    expect(res.body.data.past[0].status).toBe('EXPIRED');
    expect(res.body.data.past[0].canCancel).toBe(false);
  });
});

describe('POST /api/bookings/:id/cancel', () => {
  function cancel(id: string, authHeader = player.authHeader) {
    return request(app).post(`/api/bookings/${id}/cancel`).set('Authorization', authHeader);
  }

  it('releases a hold, frees the slot, and is safe to repeat', async () => {
    const { id } = (await holdAt(18)).body.data.booking;

    const res = await cancel(id);
    expect(res.status).toBe(200);
    expect(res.body.data.booking).toMatchObject({ status: 'CANCELLED', canCancel: false });
    expect(await slotStatusTomorrowAt(18)).toBe('AVAILABLE');

    const again = await cancel(id);
    expect(again.status).toBe(200);
    expect(again.body.data.booking.status).toBe('CANCELLED');
  });

  it('cancels a confirmed booking more than 6 hours ahead, not closer', async () => {
    const farAhead = await insertBooking({
      startsAt: tomorrowAt(20),
      status: BookingStatus.CONFIRMED,
    });
    expect((await cancel(farAhead.id)).body.data.booking.status).toBe('CANCELLED');

    const soon = await insertBooking({
      startsAt: new Date(Date.now() + 3 * HOUR_MS),
      status: BookingStatus.CONFIRMED,
    });
    const res = await cancel(soon.id);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CANCELLATION_WINDOW_CLOSED');
  });

  it('refuses lapsed holds, finished bookings and other players’ bookings', async () => {
    const lapsed = await insertBooking({
      startsAt: tomorrowAt(10),
      status: BookingStatus.PENDING,
      holdExpiresAt: new Date(Date.now() - 1000),
    });
    const played = await insertBooking({
      startsAt: new Date(Date.now() - 48 * HOUR_MS),
      status: BookingStatus.COMPLETED,
    });
    for (const id of [lapsed.id, played.id]) {
      const res = await cancel(id);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('INVALID_TRANSITION');
    }

    const other = await createTestUser('PLAYER');
    const { id } = (await holdAt(18)).body.data.booking;
    expect((await cancel(id, other.authHeader)).status).toBe(403);
    expect((await cancel(MISSING_ID)).status).toBe(404);
  });
});
