import { beforeEach, describe, expect, it } from 'vitest';

import { BookingStatus } from '../generated/prisma/client.js';
import { prisma } from '../lib/prisma.js';
import { createBookableTestCourt, createTestUser } from '../test/helpers.js';
import { expireStaleHolds } from './expire-holds.job.js';

const HOUR_MS = 60 * 60_000;
let courtId: string;
let playerId: string;

beforeEach(async () => {
  const owner = await createTestUser('OWNER');
  playerId = (await createTestUser('PLAYER')).user.id;
  courtId = (await createBookableTestCourt(owner.user.id)).court.id;
});

/** A one-hour booking `hoursAhead` from now, each on its own hour so none overlap. */
function createBooking(hoursAhead: number, status: BookingStatus, holdExpiresAt: Date | null) {
  const startsAt = new Date(Date.now() + hoursAhead * HOUR_MS);
  return prisma.booking.create({
    data: {
      courtId,
      userId: playerId,
      startsAt,
      endsAt: new Date(startsAt.getTime() + HOUR_MS),
      pricePaisa: 150000,
      status,
      holdExpiresAt,
    },
  });
}

describe('expireStaleHolds', () => {
  it('expires lapsed holds only, and does nothing on a second run', async () => {
    const lapsed = await createBooking(24, BookingStatus.PENDING, new Date(Date.now() - 1000));
    const running = await createBooking(25, BookingStatus.PENDING, new Date(Date.now() + 60_000));
    const confirmed = await createBooking(26, BookingStatus.CONFIRMED, null);

    expect(await expireStaleHolds()).toBe(1);
    expect(await expireStaleHolds()).toBe(0);

    const statusOf = async (id: string) =>
      (await prisma.booking.findUniqueOrThrow({ where: { id } })).status;
    expect(await statusOf(lapsed.id)).toBe('EXPIRED');
    expect(await statusOf(running.id)).toBe('PENDING');
    expect(await statusOf(confirmed.id)).toBe('CONFIRMED');
  });
});
