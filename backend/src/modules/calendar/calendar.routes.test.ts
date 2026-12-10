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

function getCalendar(query: Record<string, unknown>, authHeader = owner.authHeader) {
  return request(app)
    .get(`/api/me/venues/${venueId}/calendar`)
    .query(query)
    .set('Authorization', authHeader);
}

function insertBooking(
  hour: number,
  status: BookingStatus,
  source: BookingSource = BookingSource.ONLINE,
) {
  return prisma.booking.create({
    data: {
      courtId,
      userId: source === BookingSource.ONLINE ? player.user.id : null,
      customerName: source === BookingSource.WALK_IN ? 'Sita Rai' : null,
      customerPhone: source === BookingSource.WALK_IN ? '014270004' : null,
      startsAt: tomorrowAt(hour),
      endsAt: new Date(tomorrowAt(hour).getTime() + HOUR_MS),
      pricePaisa: BOOKABLE_COURT_PRICE_PAISA,
      status,
      source,
      holdExpiresAt: status === BookingStatus.PENDING ? new Date(Date.now() - 60_000) : null,
    },
  });
}

describe('GET /api/me/venues/:venueId/calendar', () => {
  it('returns the day’s slot grid, bookings with customers, and blocks with reasons', async () => {
    await insertBooking(18, BookingStatus.CONFIRMED);
    await insertBooking(19, BookingStatus.CONFIRMED, BookingSource.WALK_IN);
    await insertBooking(20, BookingStatus.CANCELLED); // not on the calendar
    await insertBooking(21, BookingStatus.PENDING); // a lapsed hold: not on the calendar either
    await prisma.block.create({
      data: { courtId, startsAt: tomorrowAt(6), endsAt: tomorrowAt(8), reason: 'Cleaning' },
    });

    const res = await getCalendar({ date: tomorrow });

    expect(res.status).toBe(200);
    const { dates, courts, bookings, blocks } = res.body.data;
    expect(dates).toEqual([tomorrow]);
    expect(courts).toHaveLength(1);
    expect(courts[0].days[0].slots).toHaveLength(16); // 06:00–22:00
    expect(courts[0].days[0].slots[12]).toMatchObject({ status: 'BOOKED' }); // 18:00
    expect(bookings.map((booking: { customer: unknown }) => booking.customer)).toEqual([
      { name: player.user.name, phone: player.user.phone },
      { name: 'Sita Rai', phone: '014270004' },
    ]);
    expect(blocks).toEqual([expect.objectContaining({ courtId, reason: 'Cleaning' })]);
  });

  it('returns a week, and refuses more than 7 days', async () => {
    const week = await getCalendar({ date: tomorrow, days: 7 });
    expect(week.body.data.dates).toHaveLength(7);
    expect(week.body.data.courts[0].days.at(-1).date).toBe(addDays(tomorrow, 6));

    expect((await getCalendar({ date: tomorrow, days: 8 })).status).toBe(400);
    expect((await getCalendar({ date: '2026-02-30' })).status).toBe(400);
  });

  it('is only for the venue’s owner', async () => {
    const otherOwner = await createTestUser('OWNER');
    expect((await getCalendar({ date: tomorrow }, otherOwner.authHeader)).status).toBe(403);
    expect((await getCalendar({ date: tomorrow }, player.authHeader)).status).toBe(403);
  });
});
