import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { app } from '../../app.js';
import { prisma } from '../../lib/prisma.js';
import { createTestUser, createTestVenue } from '../../test/helpers.js';

const h = (hours: number) => hours * 60;

/** Open every day 06:00–22:00; normal, peak 17–21, normal. */
function weekSchedule() {
  return {
    operatingHours: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
      dayOfWeek,
      openMinute: h(6),
      closeMinute: h(22),
    })),
    pricingRules: [
      { dayOfWeek: null, startMinute: h(6), endMinute: h(17), pricePaisa: 120000 },
      { dayOfWeek: null, startMinute: h(17), endMinute: h(21), pricePaisa: 160000 },
      { dayOfWeek: null, startMinute: h(21), endMinute: h(22), pricePaisa: 120000 },
    ],
  };
}

let ownerA: Awaited<ReturnType<typeof createTestUser>>;
let ownerB: Awaited<ReturnType<typeof createTestUser>>;
let player: Awaited<ReturnType<typeof createTestUser>>;
let venueOfA: Awaited<ReturnType<typeof createTestVenue>>;
let venueOfB: Awaited<ReturnType<typeof createTestVenue>>;

beforeEach(async () => {
  ownerA = await createTestUser('OWNER');
  ownerB = await createTestUser('OWNER');
  player = await createTestUser('PLAYER');
  venueOfA = await createTestVenue(ownerA.user.id); // each test venue comes with "Court A"
  venueOfB = await createTestVenue(ownerB.user.id);
});

const courtOfA = () => venueOfA.courts[0]!;
const courtOfB = () => venueOfB.courts[0]!;

describe('POST /api/venues/:venueId/courts', () => {
  const newCourt = { name: 'Court B', type: 'SEVEN_A_SIDE', surface: 'Natural grass' };

  it('adds a court to my venue with a 60-minute default slot', async () => {
    const res = await request(app)
      .post(`/api/venues/${venueOfA.id}/courts`)
      .set('Authorization', ownerA.authHeader)
      .send(newCourt);

    expect(res.status).toBe(201);
    expect(res.body.data.court).toMatchObject({
      ...newCourt,
      venueId: venueOfA.id,
      slotDurationMinutes: 60,
      isActive: true,
    });
  });

  it('rejects a second court with the same name in the same venue (409)', async () => {
    const res = await request(app)
      .post(`/api/venues/${venueOfA.id}/courts`)
      .set('Authorization', ownerA.authHeader)
      .send({ ...newCourt, name: 'Court A' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('COURT_NAME_TAKEN');
  });

  it("refuses to add a court to someone else's venue (403), and players (403)", async () => {
    const addAs = (authHeader: string) =>
      request(app)
        .post(`/api/venues/${venueOfB.id}/courts`)
        .set('Authorization', authHeader)
        .send(newCourt);

    expect((await addAs(ownerA.authHeader)).status).toBe(403);
    expect((await addAs(player.authHeader)).status).toBe(403);
    expect(await prisma.court.count({ where: { venueId: venueOfB.id } })).toBe(1);
  });
});

describe('PATCH /api/courts/:courtId', () => {
  it('renames and deactivates my court', async () => {
    const res = await request(app)
      .patch(`/api/courts/${courtOfA().id}`)
      .set('Authorization', ownerA.authHeader)
      .send({ name: 'Main court', isActive: false });

    expect(res.status).toBe(200);
    expect(res.body.data.court).toMatchObject({ name: 'Main court', isActive: false });
  });

  it("refuses to edit a court in someone else's venue (403)", async () => {
    const res = await request(app)
      .patch(`/api/courts/${courtOfB().id}`)
      .set('Authorization', ownerA.authHeader)
      .send({ isActive: false });

    expect(res.status).toBe(403);
    const unchanged = await prisma.court.findUniqueOrThrow({ where: { id: courtOfB().id } });
    expect(unchanged.isActive).toBe(true);
  });

  it('refuses a slot length that no longer fits the saved opening hours', async () => {
    const shortDay = {
      operatingHours: [{ dayOfWeek: 1, openMinute: h(6), closeMinute: h(7) }],
      pricingRules: [{ dayOfWeek: 1, startMinute: h(6), endMinute: h(7), pricePaisa: 120000 }],
    };
    await request(app)
      .put(`/api/courts/${courtOfA().id}/schedule`)
      .set('Authorization', ownerA.authHeader)
      .send(shortDay);

    const res = await request(app)
      .patch(`/api/courts/${courtOfA().id}`)
      .set('Authorization', ownerA.authHeader)
      .send({ slotDurationMinutes: 90 });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_SCHEDULE');
  });
});

describe('PUT /api/courts/:courtId/schedule', () => {
  const putSchedule = (courtId: string, authHeader: string, body: object) =>
    request(app).put(`/api/courts/${courtId}/schedule`).set('Authorization', authHeader).send(body);

  it('saves the week and returns the court with it', async () => {
    const res = await putSchedule(courtOfA().id, ownerA.authHeader, weekSchedule());

    expect(res.status).toBe(200);
    expect(res.body.data.court.operatingHours).toHaveLength(7);
    expect(res.body.data.court.pricingRules).toHaveLength(3);
  });

  it('replaces the old week instead of adding to it', async () => {
    await putSchedule(courtOfA().id, ownerA.authHeader, weekSchedule());
    const weekdaysOnly = weekSchedule();
    weekdaysOnly.operatingHours = weekdaysOnly.operatingHours.filter((d) => d.dayOfWeek !== 6);
    await putSchedule(courtOfA().id, ownerA.authHeader, weekdaysOnly);

    expect(await prisma.operatingHours.count({ where: { courtId: courtOfA().id } })).toBe(6);
    expect(await prisma.pricingRule.count({ where: { courtId: courtOfA().id } })).toBe(3);
  });

  it('rejects a week with unpriced hours and keeps the old one', async () => {
    await putSchedule(courtOfA().id, ownerA.authHeader, weekSchedule());
    const withGap = weekSchedule();
    withGap.pricingRules.splice(1, 1); // drop the peak rule

    const res = await putSchedule(courtOfA().id, ownerA.authHeader, withGap);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_SCHEDULE');
    expect(res.body.error.message).toContain('Monday: no price for 17:00–21:00');
    expect(await prisma.pricingRule.count({ where: { courtId: courtOfA().id } })).toBe(3);
  });

  it('rejects closing before opening (400 from validation)', async () => {
    const backwards = weekSchedule();
    backwards.operatingHours[0] = { dayOfWeek: 0, openMinute: h(22), closeMinute: h(6) };

    const res = await putSchedule(courtOfA().id, ownerA.authHeader, backwards);

    expect(res.status).toBe(400);
    expect(res.body.error.message).toContain('closing time must be after opening time');
  });

  it("refuses to change the schedule of someone else's court (403)", async () => {
    const res = await putSchedule(courtOfB().id, ownerA.authHeader, weekSchedule());

    expect(res.status).toBe(403);
    expect(await prisma.operatingHours.count({ where: { courtId: courtOfB().id } })).toBe(0);
  });
});

describe('DELETE /api/courts/:courtId', () => {
  it('deletes my court when it has no bookings', async () => {
    const res = await request(app)
      .delete(`/api/courts/${courtOfA().id}`)
      .set('Authorization', ownerA.authHeader);

    expect(res.status).toBe(200);
    expect(await prisma.court.count({ where: { id: courtOfA().id } })).toBe(0);
  });

  it('refuses to delete a court with bookings (409)', async () => {
    await prisma.booking.create({
      data: {
        courtId: courtOfA().id,
        startsAt: new Date('2026-12-01T12:00:00Z'),
        endsAt: new Date('2026-12-01T13:00:00Z'),
        pricePaisa: 150000,
        status: 'COMPLETED',
      },
    });

    const res = await request(app)
      .delete(`/api/courts/${courtOfA().id}`)
      .set('Authorization', ownerA.authHeader);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('COURT_HAS_BOOKINGS');
  });

  it("refuses to delete someone else's court (403)", async () => {
    const res = await request(app)
      .delete(`/api/courts/${courtOfB().id}`)
      .set('Authorization', ownerA.authHeader);

    expect(res.status).toBe(403);
    expect(await prisma.court.count({ where: { id: courtOfB().id } })).toBe(1);
  });
});
