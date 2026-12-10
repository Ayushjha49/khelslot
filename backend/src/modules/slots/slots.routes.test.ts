import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { app } from '../../app.js';
import { BookingStatus, VenueStatus } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';
import { addDays, getDayOfWeek, getKathmanduDate, kathmanduDateTimeToUtc } from '../../lib/time.js';
import { createPublicTestVenue, createTestUser } from '../../test/helpers.js';

const MISSING_COURT_ID = '00000000-0000-4000-8000-000000000000';
const NORMAL_PAISA = 120000;
const PEAK_PAISA = 160000;

// Tomorrow is always inside the window and has no PAST slots, whatever time the tests run.
const today = getKathmanduDate(new Date());
const tomorrow = addDays(today, 1);

let courtId: string;
let venueId: string;
let playerId: string;

/**
 * An approved venue whose court is open 06:00–22:00 every day except the weekday of
 * "the day after tomorrow", with a 17:00–21:00 peak price.
 */
beforeEach(async () => {
  const owner = await createTestUser('OWNER');
  playerId = (await createTestUser('PLAYER')).user.id;
  const venue = await createPublicTestVenue(owner.user.id);
  venueId = venue.id;
  courtId = venue.courts[0]!.id;

  const closedDay = getDayOfWeek(addDays(today, 2));
  await prisma.pricingRule.deleteMany({ where: { courtId } });
  await prisma.court.update({
    where: { id: courtId },
    data: {
      operatingHours: {
        create: [0, 1, 2, 3, 4, 5, 6]
          .filter((day) => day !== closedDay)
          .map((dayOfWeek) => ({ dayOfWeek, openMinute: 360, closeMinute: 1320 })),
      },
      pricingRules: {
        create: [
          { dayOfWeek: null, startMinute: 360, endMinute: 1020, pricePaisa: NORMAL_PAISA },
          { dayOfWeek: null, startMinute: 1020, endMinute: 1260, pricePaisa: PEAK_PAISA },
          { dayOfWeek: null, startMinute: 1260, endMinute: 1320, pricePaisa: NORMAL_PAISA },
        ],
      },
    },
  });
});

function getSlots(date: string, id = courtId) {
  return request(app).get(`/api/courts/${id}/slots`).query({ date });
}

/** Kathmandu "HH:00" tomorrow → UTC. */
function tomorrowAt(hour: number): Date {
  return kathmanduDateTimeToUtc(tomorrow, hour * 60);
}

async function createBooking(hour: number, status: BookingStatus, holdExpiresAt: Date | null) {
  await prisma.booking.create({
    data: {
      courtId,
      userId: playerId,
      startsAt: tomorrowAt(hour),
      endsAt: tomorrowAt(hour + 1),
      pricePaisa: NORMAL_PAISA,
      status,
      holdExpiresAt,
    },
  });
}

describe('GET /api/courts/:courtId/slots', () => {
  it('returns the day as priced slots, without login', async () => {
    const res = await getSlots(tomorrow);

    expect(res.status).toBe(200);
    expect(res.body.data.date).toBe(tomorrow);
    expect(res.body.data.court).toMatchObject({ id: courtId, slotDurationMinutes: 60 });

    const slots = res.body.data.slots;
    expect(slots).toHaveLength(16);
    expect(slots[0]).toEqual({
      startsAt: tomorrowAt(6).toISOString(),
      endsAt: tomorrowAt(7).toISOString(),
      pricePaisa: NORMAL_PAISA,
      status: 'AVAILABLE',
    });
    expect(slots[11].startsAt).toBe(tomorrowAt(17).toISOString());
    expect(slots[11].pricePaisa).toBe(PEAK_PAISA);
  });

  it('shows booked, held and blocked slots, and frees expired holds', async () => {
    const inFiveMinutes = new Date(Date.now() + 5 * 60_000);
    const aMinuteAgo = new Date(Date.now() - 60_000);
    await createBooking(8, BookingStatus.CONFIRMED, null);
    await createBooking(9, BookingStatus.PENDING, inFiveMinutes);
    await createBooking(10, BookingStatus.PENDING, aMinuteAgo); // expired, cron hasn't run yet
    await createBooking(11, BookingStatus.CANCELLED, null);
    await prisma.block.create({
      data: { courtId, startsAt: tomorrowAt(12), endsAt: tomorrowAt(14), reason: 'Maintenance' },
    });

    const res = await getSlots(tomorrow);
    const statusAt = (hour: number) =>
      res.body.data.slots.find(
        (slot: { startsAt: string }) => slot.startsAt === tomorrowAt(hour).toISOString(),
      ).status;

    expect(statusAt(7)).toBe('AVAILABLE');
    expect(statusAt(8)).toBe('BOOKED');
    expect(statusAt(9)).toBe('HELD');
    expect(statusAt(10)).toBe('AVAILABLE');
    expect(statusAt(11)).toBe('AVAILABLE');
    expect(statusAt(12)).toBe('BLOCKED');
    expect(statusAt(13)).toBe('BLOCKED');
    expect(statusAt(14)).toBe('AVAILABLE');
    // Nothing about who booked or why it's blocked reaches the public.
    expect(JSON.stringify(res.body)).not.toContain('Maintenance');
    expect(JSON.stringify(res.body)).not.toContain(playerId);
  });

  it('returns no slots on a day the court is closed', async () => {
    const res = await getSlots(addDays(today, 2));

    expect(res.status).toBe(200);
    expect(res.body.data.slots).toEqual([]);
  });

  it('accepts today up to 13 days ahead, and refuses dates outside that window', async () => {
    expect((await getSlots(today)).status).toBe(200);
    expect((await getSlots(addDays(today, 13))).status).toBe(200);

    for (const date of [addDays(today, -1), addDays(today, 14)]) {
      const res = await getSlots(date);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('DATE_OUT_OF_RANGE');
    }
  });

  it('rejects a missing or malformed date', async () => {
    for (const date of [undefined, '10-12-2026', '2026-02-30']) {
      const res = await request(app).get(`/api/courts/${courtId}/slots`).query({ date });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('answers 404 for a court the public cannot see', async () => {
    expect((await getSlots(tomorrow, MISSING_COURT_ID)).status).toBe(404);

    await prisma.court.update({ where: { id: courtId }, data: { isActive: false } });
    expect((await getSlots(tomorrow)).status).toBe(404);

    await prisma.court.update({ where: { id: courtId }, data: { isActive: true } });
    await prisma.venue.update({ where: { id: venueId }, data: { isActive: false } });
    expect((await getSlots(tomorrow)).status).toBe(404);

    await prisma.venue.update({
      where: { id: venueId },
      data: { isActive: true, status: VenueStatus.PENDING_APPROVAL },
    });
    expect((await getSlots(tomorrow)).status).toBe(404);
  });
});
