import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { app } from '../../app.js';
import { BookingSource, BookingStatus } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';
import { addDays, getKathmanduDate, kathmanduDateTimeToUtc } from '../../lib/time.js';
import { createBookableTestCourt, createTestUser } from '../../test/helpers.js';

const HOUR_MS = 60 * 60_000;
const today = getKathmanduDate(new Date());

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

/** A booking `daysAgo` days before today at a Kathmandu hour, for a price in rupees. */
function insertBooking(
  daysAgo: number,
  hour: number,
  rupees: number,
  status: BookingStatus,
  options: { source?: BookingSource; courtId?: string } = {},
) {
  const startsAt = kathmanduDateTimeToUtc(addDays(today, -daysAgo), hour * 60);
  return prisma.booking.create({
    data: {
      courtId: options.courtId ?? courtId,
      userId: options.source === BookingSource.WALK_IN ? null : player.user.id,
      startsAt,
      endsAt: new Date(startsAt.getTime() + HOUR_MS),
      pricePaisa: rupees * 100,
      status,
      source: options.source ?? BookingSource.ONLINE,
      holdExpiresAt: status === BookingStatus.PENDING ? new Date(Date.now() + 60_000) : null,
    },
  });
}

describe('GET /api/me/venues/:venueId/stats', () => {
  it('adds up revenue, bookings, occupancy and busy hours by Kathmandu day', async () => {
    // Counted:
    await insertBooking(0, 18, 1500, BookingStatus.CONFIRMED); // today
    await insertBooking(0, 19, 1600, BookingStatus.NO_SHOW, { source: BookingSource.WALK_IN }); // no money
    await insertBooking(3, 18, 1200, BookingStatus.COMPLETED);
    await insertBooking(6, 7, 1000, BookingStatus.NO_SHOW); // online no-show: prepaid, kept
    await insertBooking(10, 18, 1400, BookingStatus.COMPLETED);
    // Not counted: cancelled, a hold, outside the 30 days, another venue.
    await insertBooking(1, 18, 9900, BookingStatus.CANCELLED);
    await insertBooking(0, 6, 9900, BookingStatus.PENDING);
    await insertBooking(30, 18, 9900, BookingStatus.COMPLETED);
    const other = await createBookableTestCourt(owner.user.id);
    await insertBooking(0, 18, 9900, BookingStatus.CONFIRMED, { courtId: other.court.id });

    const res = await request(app)
      .get(`/api/me/venues/${venueId}/stats`)
      .set('Authorization', owner.authHeader);

    expect(res.status).toBe(200);
    const stats = res.body.data;
    expect(stats.today).toBe(today);
    expect(stats.revenue).toEqual({
      todayPaisa: 150000,
      last7DaysPaisa: 150000 + 120000 + 100000,
      last30DaysPaisa: 150000 + 120000 + 100000 + 140000,
    });
    expect(stats.bookings).toMatchObject({ today: 2, last7Days: 4, last30Days: 5 });
    // 1 court open 16 h a day for 30 days; 5 one-hour bookings.
    expect(stats.occupancy).toEqual({
      last30DaysPercent: 1,
      bookedMinutes: 5 * 60,
      openMinutes: 30 * 16 * 60,
    });
    expect(stats.daily).toHaveLength(30);
    expect(stats.daily.at(-1)).toEqual({ date: today, bookings: 2, revenuePaisa: 150000 });
    expect(stats.daily.at(-4)).toEqual({
      date: addDays(today, -3),
      bookings: 1,
      revenuePaisa: 120000,
    });
    expect(stats.hourly[18]).toEqual({ hour: 18, bookings: 3 });
    expect(stats.busiestHours).toEqual([
      { hour: 18, bookings: 3 },
      { hour: 7, bookings: 1 },
      { hour: 19, bookings: 1 },
    ]);
  });

  it('counts upcoming confirmed bookings', async () => {
    const startsAt = kathmanduDateTimeToUtc(addDays(today, 2), 18 * 60);
    await prisma.booking.create({
      data: {
        courtId,
        userId: player.user.id,
        startsAt,
        endsAt: new Date(startsAt.getTime() + HOUR_MS),
        pricePaisa: 150000,
        status: BookingStatus.CONFIRMED,
      },
    });
    const res = await request(app)
      .get(`/api/me/venues/${venueId}/stats`)
      .set('Authorization', owner.authHeader);
    expect(res.body.data.bookings.upcoming).toBe(1);
    expect(res.body.data.revenue.last30DaysPaisa).toBe(0); // the day after tomorrow isn't in it
  });

  it('is only for the venue’s owner', async () => {
    const otherOwner = await createTestUser('OWNER');
    const res = await request(app)
      .get(`/api/me/venues/${venueId}/stats`)
      .set('Authorization', otherOwner.authHeader);
    expect(res.status).toBe(403);
  });
});
