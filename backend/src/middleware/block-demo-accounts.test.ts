import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { app } from '../app.js';
import type { Role } from '../generated/prisma/client.js';
import { prisma } from '../lib/prisma.js';
import { addDays, getKathmanduDate, kathmanduDateTimeToUtc } from '../lib/time.js';
import { signAccessToken } from '../modules/auth/auth.tokens.js';
import { createBookableTestCourt, createTestUser } from '../test/helpers.js';
import { DEMO_ACCOUNT_MESSAGE } from './block-demo-accounts.js';

// .env.test lists these two emails in DEMO_ACCOUNT_EMAILS.
async function createDemoUser(role: Role, email: string) {
  const user = await prisma.user.create({
    data: { name: `Demo ${role}`, email, phone: '9800000000', passwordHash: 'x', role },
  });
  return { user, authHeader: `Bearer ${signAccessToken({ id: user.id, role })}` };
}

// The guard runs before validation and before any lookup, so ids need not exist.
const ANY_ID = '00000000-0000-4000-8000-000000000000';
const tomorrowAt = (hour: number) =>
  kathmanduDateTimeToUtc(addDays(getKathmanduDate(new Date()), 1), hour * 60).toISOString();

let demoOwner: Awaited<ReturnType<typeof createDemoUser>>;
let demoPlayer: Awaited<ReturnType<typeof createDemoUser>>;

beforeEach(async () => {
  demoOwner = await createDemoUser('OWNER', 'demo-owner@test.com');
  demoPlayer = await createDemoUser('PLAYER', 'demo-player@test.com');
});

function expectDemoBlocked(res: request.Response) {
  expect(res.status).toBe(403);
  expect(res.body).toEqual({
    success: false,
    error: { code: 'DEMO_ACCOUNT_READ_ONLY', message: DEMO_ACCOUNT_MESSAGE },
  });
}

describe('blockDemoAccounts', () => {
  it('stops the demo owner from changing what visitors see', async () => {
    const auth = demoOwner.authHeader;
    const blocked = [
      request(app).patch(`/api/venues/${ANY_ID}`).send({ name: 'Renamed' }),
      request(app).post(`/api/venues/${ANY_ID}/deactivate`),
      request(app).delete(`/api/venues/${ANY_ID}`),
      request(app).post(`/api/venues/${ANY_ID}/courts`).send({ name: 'Court Z' }),
      request(app).patch(`/api/courts/${ANY_ID}`).send({ name: 'Renamed' }),
      request(app).delete(`/api/courts/${ANY_ID}`),
      request(app).put(`/api/reviews/${ANY_ID}/reply`).send({ reply: 'Hello' }),
      request(app).post('/api/uploads/venue-image-signature'),
    ];
    for (const req of blocked) expectDemoBlocked(await req.set('Authorization', auth));
  });

  it('stops the demo player from posting a public review', async () => {
    const res = await request(app)
      .post('/api/reviews')
      .set('Authorization', demoPlayer.authHeader)
      .send({ bookingId: ANY_ID, rating: 1, comment: 'Anything at all' });
    expectDemoBlocked(res);
  });

  it('keeps booking and the everyday owner tools working for the demo accounts', async () => {
    const { court } = await createBookableTestCourt(demoOwner.user.id);

    const hold = await request(app)
      .post('/api/bookings')
      .set('Authorization', demoPlayer.authHeader)
      .send({ courtId: court.id, startsAt: tomorrowAt(18) });
    expect(hold.status).toBe(201);

    const block = await request(app)
      .post(`/api/courts/${court.id}/blocks`)
      .set('Authorization', demoOwner.authHeader)
      .send({ startsAt: tomorrowAt(8), endsAt: tomorrowAt(9), reason: 'Turf maintenance' });
    expect(block.status).toBe(201);
  });

  it('leaves every other owner alone', async () => {
    const owner = await createTestUser('OWNER');
    const { venue } = await createBookableTestCourt(owner.user.id);

    const res = await request(app)
      .patch(`/api/venues/${venue.id}`)
      .set('Authorization', owner.authHeader)
      .send({ name: 'Renamed Futsal' });
    expect(res.status).toBe(200);
  });
});
