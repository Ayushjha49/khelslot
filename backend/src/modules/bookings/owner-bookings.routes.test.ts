import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { app } from '../../app.js';
import { BookingSource, BookingStatus } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';
import { addDays, getKathmanduDate, kathmanduDateTimeToUtc } from '../../lib/time.js';
import {
  BOOKABLE_COURT_PRICE_PAISA,
  createBookableTestCourt,
  createTestUser,
} from '../../test/helpers.js';

const HOUR_MS = 60 * 60_000;
const tomorrow = addDays(getKathmanduDate(new Date()), 1);
const tomorrowAt = (hour: number) => kathmanduDateTimeToUtc(tomorrow, hour * 60);

let owner: Awaited<ReturnType<typeof createTestUser>>;
let player: Awaited<ReturnType<typeof createTestUser>>;
let courtId: string;
let venueId: string;

beforeEach(async () => {
  owner = await createTestUser('OWNER');
  player = await createTestUser('PLAYER');
  const bookable = await createBookableTestCourt(owner.user.id);
  courtId = bookable.court.id;
  venueId = bookable.venue.id;
});

const walkInBody = (startsAt: Date, overrides: Record<string, unknown> = {}) => ({
  startsAt: startsAt.toISOString(),
  customerName: 'Ram Thapa',
  customerPhone: '9841000000',
  ...overrides,
});

function postWalkIn(body: Record<string, unknown>, authHeader = owner.authHeader, court = courtId) {
  return request(app)
    .post(`/api/courts/${court}/walk-ins`)
    .set('Authorization', authHeader)
    .send(body);
}

function postAction(bookingId: string, action: string, authHeader = owner.authHeader) {
  return request(app).post(`/api/bookings/${bookingId}/${action}`).set('Authorization', authHeader);
}

/** A confirmed booking straight in the DB, at any time (the API refuses past slots). */
function insertBooking(
  startsAt: Date,
  data: Partial<{ source: BookingSource; userId: string | null; status: BookingStatus }> = {},
) {
  return prisma.booking.create({
    data: {
      courtId,
      userId: data.userId === undefined ? player.user.id : data.userId,
      startsAt,
      endsAt: new Date(startsAt.getTime() + HOUR_MS),
      pricePaisa: BOOKABLE_COURT_PRICE_PAISA,
      status: data.status ?? BookingStatus.CONFIRMED,
      source: data.source ?? BookingSource.ONLINE,
      customerName: data.source === BookingSource.WALK_IN ? 'Walk-in' : null,
      customerPhone: data.source === BookingSource.WALK_IN ? '9841000000' : null,
    },
  });
}

async function slotStatusTomorrowAt(hour: number): Promise<string> {
  const res = await request(app).get(`/api/courts/${courtId}/slots`).query({ date: tomorrow });
  return res.body.data.slots.find(
    (slot: { startsAt: string }) => slot.startsAt === tomorrowAt(hour).toISOString(),
  ).status;
}

describe('POST /api/courts/:courtId/walk-ins', () => {
  it('books the slot as a confirmed walk-in at the server-side price', async () => {
    const res = await postWalkIn(walkInBody(tomorrowAt(18), { pricePaisa: 1 }));

    expect(res.status).toBe(201);
    expect(res.body.data.booking).toMatchObject({
      status: 'CONFIRMED',
      source: 'WALK_IN',
      pricePaisa: BOOKABLE_COURT_PRICE_PAISA,
      customer: { name: 'Ram Thapa', phone: '9841000000' },
      canCancel: true,
      canComplete: false,
    });
    expect(await slotStatusTomorrowAt(18)).toBe('BOOKED');
  });

  it('refuses a taken slot with the same 409 SLOT_TAKEN as online booking', async () => {
    const hold = await request(app)
      .post('/api/bookings')
      .set('Authorization', player.authHeader)
      .send({ courtId, startsAt: tomorrowAt(18).toISOString() });
    expect(hold.status).toBe(201);
    await insertBooking(tomorrowAt(19));

    expect((await postWalkIn(walkInBody(tomorrowAt(18)))).body.error.code).toBe('SLOT_TAKEN');
    const res = await postWalkIn(walkInBody(tomorrowAt(19)));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SLOT_TAKEN');
  });

  it('makes a player’s booking of the same slot fail afterwards', async () => {
    await postWalkIn(walkInBody(tomorrowAt(18)));
    const res = await request(app)
      .post('/api/bookings')
      .set('Authorization', player.authHeader)
      .send({ courtId, startsAt: tomorrowAt(18).toISOString() });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SLOT_TAKEN');
  });

  it('refuses blocked, past and made-up slots, and bad customer details', async () => {
    await prisma.block.create({
      data: { courtId, startsAt: tomorrowAt(10), endsAt: tomorrowAt(12) },
    });
    expect((await postWalkIn(walkInBody(tomorrowAt(11)))).body.error.code).toBe('SLOT_UNAVAILABLE');
    const yesterday = kathmanduDateTimeToUtc(addDays(tomorrow, -2), 18 * 60);
    expect((await postWalkIn(walkInBody(yesterday))).body.error.code).toBe('DATE_OUT_OF_RANGE');
    const offGrid = new Date(tomorrowAt(18).getTime() + 15 * 60_000);
    expect((await postWalkIn(walkInBody(offGrid))).body.error.code).toBe('INVALID_SLOT');

    const res = await postWalkIn(walkInBody(tomorrowAt(18), { customerPhone: '123' }));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('allows walk-ins further ahead than players can book (owner window)', async () => {
    const in30Days = kathmanduDateTimeToUtc(addDays(tomorrow, 29), 18 * 60);
    expect((await postWalkIn(walkInBody(in30Days))).status).toBe(201);
  });

  it('refuses an inactive court', async () => {
    await prisma.court.update({ where: { id: courtId }, data: { isActive: false } });
    const res = await postWalkIn(walkInBody(tomorrowAt(18)));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('COURT_INACTIVE');
  });

  it('is only for the court’s own owner', async () => {
    const otherOwner = await createTestUser('OWNER');
    expect((await postWalkIn(walkInBody(tomorrowAt(18)), otherOwner.authHeader)).status).toBe(403);
    expect((await postWalkIn(walkInBody(tomorrowAt(18)), player.authHeader)).status).toBe(403);
    expect((await postWalkIn(walkInBody(tomorrowAt(18)), owner.authHeader, venueId)).status).toBe(
      404,
    );
  });
});

describe('POST /api/bookings/:id/complete and /no-show', () => {
  it('marks a started booking played or no-show, and repeating is harmless', async () => {
    const started = await insertBooking(new Date(Date.now() - 30 * 60_000));
    const res = await postAction(started.id, 'complete');
    expect(res.status).toBe(200);
    expect(res.body.data.booking).toMatchObject({
      status: 'COMPLETED',
      canComplete: false,
      canMarkNoShow: false,
      customer: { name: player.user.name, phone: player.user.phone },
    });
    expect((await postAction(started.id, 'complete')).status).toBe(200);
    // Final: it can't become a no-show afterwards.
    expect((await postAction(started.id, 'no-show')).body.error.code).toBe('INVALID_TRANSITION');

    const other = await insertBooking(new Date(Date.now() - 3 * HOUR_MS));
    expect((await postAction(other.id, 'no-show')).body.data.booking.status).toBe('NO_SHOW');
  });

  it('refuses a booking that has not started yet', async () => {
    const future = await insertBooking(tomorrowAt(18));
    const res = await postAction(future.id, 'no-show');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('BOOKING_NOT_STARTED');
  });

  it('is only for the venue’s owner', async () => {
    const started = await insertBooking(new Date(Date.now() - 30 * 60_000));
    const otherOwner = await createTestUser('OWNER');
    expect((await postAction(started.id, 'complete', otherOwner.authHeader)).status).toBe(403);
    expect((await postAction(started.id, 'complete', player.authHeader)).status).toBe(403);
    expect((await postAction(venueId, 'complete')).status).toBe(404);
  });
});

describe('POST /api/bookings/:id/cancel by the owner', () => {
  it('cancels an upcoming walk-in and frees the slot', async () => {
    const created = await postWalkIn(walkInBody(tomorrowAt(18)));
    const res = await postAction(created.body.data.booking.id, 'cancel');
    expect(res.status).toBe(200);
    expect(res.body.data.booking.status).toBe('CANCELLED');
    expect(await slotStatusTomorrowAt(18)).toBe('AVAILABLE');

    // A double click: the second cancel answers with the same cancelled booking.
    const again = await postAction(created.body.data.booking.id, 'cancel');
    expect(again.status).toBe(200);
    expect(again.body.data.booking.status).toBe('CANCELLED');
  });

  it('refuses online bookings, started walk-ins and other venues’ walk-ins', async () => {
    const online = await insertBooking(tomorrowAt(18));
    expect((await postAction(online.id, 'cancel')).body.error.code).toBe('NOT_A_WALK_IN');

    const started = await insertBooking(new Date(Date.now() - 10 * 60_000), {
      source: BookingSource.WALK_IN,
      userId: null,
    });
    expect((await postAction(started.id, 'cancel')).body.error.code).toBe('BOOKING_STARTED');

    const walkIn = await postWalkIn(walkInBody(tomorrowAt(20)));
    const otherOwner = await createTestUser('OWNER');
    expect(
      (await postAction(walkIn.body.data.booking.id, 'cancel', otherOwner.authHeader)).status,
    ).toBe(403);
  });
});
