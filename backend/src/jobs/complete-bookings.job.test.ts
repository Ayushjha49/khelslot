import { beforeEach, describe, expect, it } from 'vitest';

import { BookingStatus } from '../generated/prisma/client.js';
import { prisma } from '../lib/prisma.js';
import {
  BOOKABLE_COURT_PRICE_PAISA,
  createBookableTestCourt,
  createTestUser,
} from '../test/helpers.js';
import { AUTO_COMPLETE_AFTER_HOURS, completeFinishedBookings } from './complete-bookings.job.js';

const HOUR_MS = 60 * 60_000;
const now = new Date();

let courtId: string;
let userId: string;

beforeEach(async () => {
  const owner = await createTestUser('OWNER');
  userId = (await createTestUser('PLAYER')).user.id;
  courtId = (await createBookableTestCourt(owner.user.id)).court.id;
});

function insertBookingEndedHoursAgo(hours: number, status: BookingStatus) {
  const endsAt = new Date(now.getTime() - hours * HOUR_MS);
  return prisma.booking.create({
    data: {
      courtId,
      userId,
      startsAt: new Date(endsAt.getTime() - HOUR_MS),
      endsAt,
      pricePaisa: BOOKABLE_COURT_PRICE_PAISA,
      status,
    },
  });
}

describe('completeFinishedBookings', () => {
  it('completes confirmed bookings only after the no-show grace period', async () => {
    const old = await insertBookingEndedHoursAgo(
      AUTO_COMPLETE_AFTER_HOURS + 1,
      BookingStatus.CONFIRMED,
    );
    const recent = await insertBookingEndedHoursAgo(
      AUTO_COMPLETE_AFTER_HOURS - 1,
      BookingStatus.CONFIRMED,
    );
    const noShow = await insertBookingEndedHoursAgo(
      AUTO_COMPLETE_AFTER_HOURS + 3,
      BookingStatus.NO_SHOW,
    );

    expect(await completeFinishedBookings(now)).toBe(1);
    const statusOf = async (id: string) =>
      (await prisma.booking.findUniqueOrThrow({ where: { id } })).status;
    expect(await statusOf(old.id)).toBe(BookingStatus.COMPLETED);
    expect(await statusOf(recent.id)).toBe(BookingStatus.CONFIRMED);
    expect(await statusOf(noShow.id)).toBe(BookingStatus.NO_SHOW);

    expect(await completeFinishedBookings(now)).toBe(0); // idempotent
  });
});
