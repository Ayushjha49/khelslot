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
import { createBooking } from '../bookings/bookings.service.js';
import { createBlock } from './blocks.service.js';

const HOUR_MS = 60 * 60_000;
const MISSING_ID = '00000000-0000-4000-8000-000000000000';
const tomorrow = addDays(getKathmanduDate(new Date()), 1);
const tomorrowAt = (hour: number) => kathmanduDateTimeToUtc(tomorrow, hour * 60);

let owner: Awaited<ReturnType<typeof createTestUser>>;
let player: Awaited<ReturnType<typeof createTestUser>>;
let courtId: string;

beforeEach(async () => {
  owner = await createTestUser('OWNER');
  player = await createTestUser('PLAYER');
  courtId = (await createBookableTestCourt(owner.user.id)).court.id;
});

function postBlock(startHour: number, endHour: number, authHeader = owner.authHeader) {
  return request(app)
    .post(`/api/courts/${courtId}/blocks`)
    .set('Authorization', authHeader)
    .send({
      startsAt: tomorrowAt(startHour).toISOString(),
      endsAt: tomorrowAt(endHour).toISOString(),
      reason: 'Turf maintenance',
    });
}

function insertBooking(hour: number, status: BookingStatus, holdExpiresAt: Date | null = null) {
  return prisma.booking.create({
    data: {
      courtId,
      userId: player.user.id,
      startsAt: tomorrowAt(hour),
      endsAt: new Date(tomorrowAt(hour).getTime() + HOUR_MS),
      pricePaisa: BOOKABLE_COURT_PRICE_PAISA,
      status,
      holdExpiresAt,
    },
  });
}

async function slotStatusesTomorrow(hours: number[]): Promise<string[]> {
  const res = await request(app).get(`/api/courts/${courtId}/slots`).query({ date: tomorrow });
  const slots = res.body.data.slots as { startsAt: string; status: string }[];
  return hours.map(
    (hour) => slots.find((slot) => slot.startsAt === tomorrowAt(hour).toISOString())!.status,
  );
}

describe('POST /api/courts/:courtId/blocks', () => {
  it('closes the slots inside the block for players', async () => {
    const res = await postBlock(10, 12);
    expect(res.status).toBe(201);
    expect(res.body.data.block).toMatchObject({ courtId, reason: 'Turf maintenance' });
    expect(await slotStatusesTomorrow([9, 10, 11, 12])).toEqual([
      'AVAILABLE',
      'BLOCKED',
      'BLOCKED',
      'AVAILABLE',
    ]);
  });

  it('refuses to cover a confirmed booking or a running hold, not a lapsed hold', async () => {
    await insertBooking(10, BookingStatus.CONFIRMED);
    await insertBooking(14, BookingStatus.PENDING, new Date(Date.now() + 5 * 60_000));
    await insertBooking(17, BookingStatus.PENDING, new Date(Date.now() - 60_000));

    const covered = await postBlock(9, 11);
    expect(covered.status).toBe(409);
    expect(covered.body.error.code).toBe('BLOCK_HAS_BOOKINGS');
    expect((await postBlock(14, 15)).body.error.code).toBe('BLOCK_HAS_BOOKINGS');
    expect((await postBlock(17, 18)).status).toBe(201);
  });

  it('refuses overlapping blocks, past starts and an end before the start', async () => {
    await postBlock(10, 12);
    expect((await postBlock(11, 13)).body.error.code).toBe('BLOCK_OVERLAP');
    expect((await postBlock(12, 13)).status).toBe(201); // touching is fine

    const past = await request(app)
      .post(`/api/courts/${courtId}/blocks`)
      .set('Authorization', owner.authHeader)
      .send({
        startsAt: new Date(Date.now() - HOUR_MS).toISOString(),
        endsAt: new Date(Date.now() + HOUR_MS).toISOString(),
      });
    expect(past.body.error.code).toBe('BLOCK_IN_PAST');
    expect((await postBlock(15, 14)).body.error.code).toBe('VALIDATION_ERROR');
  });

  it('is only for the court’s own owner', async () => {
    const otherOwner = await createTestUser('OWNER');
    expect((await postBlock(10, 11, otherOwner.authHeader)).status).toBe(403);
    expect((await postBlock(10, 11, player.authHeader)).status).toBe(403);
  });

  it('never lets a block and a hold on the same slot both win (court lock)', async () => {
    for (let hour = 8; hour < 14; hour++) {
      const results = await Promise.allSettled([
        createBlock(courtId, owner.user.id, {
          startsAt: tomorrowAt(hour),
          endsAt: tomorrowAt(hour + 1),
          reason: null,
        }),
        createBooking(player.user.id, { courtId, startsAt: tomorrowAt(hour) }),
      ]);
      expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
      // Free the player's hold limit (2) for the next round.
      await prisma.booking.updateMany({
        where: { userId: player.user.id },
        data: { status: BookingStatus.CANCELLED },
      });
    }
  });
});

describe('DELETE /api/blocks/:blockId', () => {
  it('reopens the slots', async () => {
    const created = await postBlock(10, 12);
    const res = await request(app)
      .delete(`/api/blocks/${created.body.data.block.id}`)
      .set('Authorization', owner.authHeader);
    expect(res.status).toBe(200);
    expect(await slotStatusesTomorrow([10, 11])).toEqual(['AVAILABLE', 'AVAILABLE']);
  });

  it('is only for the court’s own owner', async () => {
    const created = await postBlock(10, 12);
    const otherOwner = await createTestUser('OWNER');
    const deleteAs = (id: string, authHeader: string) =>
      request(app).delete(`/api/blocks/${id}`).set('Authorization', authHeader);

    expect((await deleteAs(created.body.data.block.id, otherOwner.authHeader)).status).toBe(403);
    expect((await deleteAs(MISSING_ID, owner.authHeader)).status).toBe(404);
  });
});
