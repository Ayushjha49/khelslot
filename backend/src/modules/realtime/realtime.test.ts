import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import { io as connectClient, type Socket as ClientSocket } from 'socket.io-client';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { app } from '../../app.js';
import { BookingStatus } from '../../generated/prisma/client.js';
import { expireStaleHolds } from '../../jobs/expire-holds.job.js';
import type { KhaltiLookupResult } from '../../lib/khalti.js';
import { prisma } from '../../lib/prisma.js';
import { closeSocketServer, initSocketServer } from '../../lib/socket.js';
import { addDays, getKathmanduDate, kathmanduDateTimeToUtc } from '../../lib/time.js';
import {
  BOOKABLE_COURT_PRICE_PAISA,
  createBookableTestCourt,
  createTestUser,
} from '../../test/helpers.js';
import type { ServerToClientEvents } from './realtime.types.js';

// Khalti stand-in, as in payments.routes.test.ts: the test decides what "Khalti" answers.
const khalti = vi.hoisted(() => ({ initiate: vi.fn(), lookup: vi.fn() }));
vi.mock('../../lib/khalti.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/khalti.js')>()),
  initiateKhaltiPayment: khalti.initiate,
  lookupKhaltiPayment: khalti.lookup,
}));

const tomorrow = addDays(getKathmanduDate(new Date()), 1);
const dayAfter = addDays(tomorrow, 1);
const tomorrowAt = (hour: number) => kathmanduDateTimeToUtc(tomorrow, hour * 60);

/** How long "nothing arrives" is given to prove itself. Events on localhost take ~1 ms. */
const SILENCE_MS = 200;

// A real HTTP server on a free port with the socket server attached, as in server.ts.
const httpServer = createServer(app);
let url: string;

beforeAll(async () => {
  initSocketServer(httpServer);
  await new Promise<void>((resolve) => httpServer.listen(0, resolve));
  url = `http://localhost:${(httpServer.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await closeSocketServer(); // also closes httpServer
});

const clients: ClientSocket[] = [];
afterEach(() => {
  clients.splice(0).forEach((client) => client.disconnect());
});

/** A connected client. `authHeader` (from createTestUser) logs it in; without one it's a guest. */
async function connect(authHeader?: string): Promise<ClientSocket> {
  const token = authHeader?.replace('Bearer ', '');
  const client = connectClient(url, {
    auth: token ? { token } : {},
    transports: ['websocket'],
    forceNew: true,
    reconnection: false,
  });
  clients.push(client);
  await new Promise<void>((resolve, reject) => {
    client.once('connect', resolve);
    client.once('connect_error', reject);
  });
  return client;
}

type EventName = keyof ServerToClientEvents;

/** Resolves with the next `event` payload, or fails after a second (the acceptance bound). */
function nextEvent<E extends EventName>(client: ClientSocket, event: E) {
  return new Promise<Parameters<ServerToClientEvents[E]>[0]>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no ${event} within 1 s`)), 1000);
    client.once(event as string, (payload: Parameters<ServerToClientEvents[E]>[0]) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

/** Collects every `event` a client receives, to assert that nothing arrived. */
function recordEvents(client: ClientSocket, event: EventName): unknown[] {
  const received: unknown[] = [];
  client.on(event, (payload: unknown) => received.push(payload));
  return received;
}

const silence = () => new Promise((resolve) => setTimeout(resolve, SILENCE_MS));

let owner: Awaited<ReturnType<typeof createTestUser>>;
let player: Awaited<ReturnType<typeof createTestUser>>;
let courtId: string;
let venueId: string;

beforeEach(async () => {
  owner = await createTestUser('OWNER');
  player = await createTestUser('PLAYER');
  const { venue, court } = await createBookableTestCourt(owner.user.id);
  courtId = court.id;
  venueId = venue.id;
  khalti.initiate.mockReset();
  khalti.lookup.mockReset();
});

async function hold(hour: number) {
  const res = await request(app)
    .post('/api/bookings')
    .set('Authorization', player.authHeader)
    .send({ courtId, startsAt: tomorrowAt(hour).toISOString() });
  expect(res.status).toBe(201);
  return res.body.data.booking.id as string;
}

describe('court rooms (live slot grid)', () => {
  it('tells a guest watching the court and day that a slot was held', async () => {
    const viewer = await connect();
    expect(await viewer.emitWithAck('court:join', { courtId, date: tomorrow })).toEqual({
      success: true,
    });

    const event = nextEvent(viewer, 'slot:updated');
    await hold(18);

    expect(await event).toEqual({ courtId, date: tomorrow });
  });

  it('does not bother viewers of another day, or viewers who left', async () => {
    const otherDay = await connect();
    await otherDay.emitWithAck('court:join', { courtId, date: dayAfter });
    const left = await connect();
    await left.emitWithAck('court:join', { courtId, date: tomorrow });
    await left.emitWithAck('court:leave', { courtId, date: tomorrow });
    const otherDayEvents = recordEvents(otherDay, 'slot:updated');
    const leftEvents = recordEvents(left, 'slot:updated');

    await hold(18);
    await silence();

    expect(otherDayEvents).toEqual([]);
    expect(leftEvents).toEqual([]);
  });

  it('announces a cancelled hold, and says nothing for an idempotent retry', async () => {
    const bookingId = await hold(18);
    const viewer = await connect();
    await viewer.emitWithAck('court:join', { courtId, date: tomorrow });
    const events = recordEvents(viewer, 'slot:updated');

    // Same slot again: same booking back, nothing changed, nothing announced.
    await request(app)
      .post('/api/bookings')
      .set('Authorization', player.authHeader)
      .send({ courtId, startsAt: tomorrowAt(18).toISOString() })
      .expect(200);
    await silence();
    expect(events).toEqual([]);

    await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', player.authHeader)
      .expect(200);
    await silence();
    expect(events).toEqual([{ courtId, date: tomorrow }]);
  });

  it('announces holds expired by the cron job', async () => {
    const startsAt = tomorrowAt(18);
    await prisma.booking.create({
      data: {
        courtId,
        userId: player.user.id,
        startsAt,
        endsAt: tomorrowAt(19),
        pricePaisa: BOOKABLE_COURT_PRICE_PAISA,
        status: BookingStatus.PENDING,
        holdExpiresAt: new Date(Date.now() - 60_000),
      },
    });
    const viewer = await connect();
    await viewer.emitWithAck('court:join', { courtId, date: tomorrow });

    const event = nextEvent(viewer, 'slot:updated');
    expect(await expireStaleHolds()).toBe(1);

    expect(await event).toEqual({ courtId, date: tomorrow });
  });

  it('answers a malformed join with VALIDATION_ERROR', async () => {
    const viewer = await connect();
    const answer = await viewer.emitWithAck('court:join', { courtId: 'nope', date: '2026-02-30' });
    expect(answer).toMatchObject({ success: false, error: { code: 'VALIDATION_ERROR' } });
  });

  it('refuses commands past the per-connection budget, without dropping the connection', async () => {
    const viewer = await connect();
    const join = { courtId, date: tomorrow };
    const answers = await Promise.all(
      Array.from({ length: 31 }, () => viewer.emitWithAck('court:join', join)),
    );
    expect(answers.slice(0, 30).every((answer) => answer.success)).toBe(true);
    expect(answers[30]).toMatchObject({ success: false, error: { code: 'TOO_MANY_REQUESTS' } });
    expect(viewer.connected).toBe(true);
  });
});

describe('connection auth', () => {
  it('refuses a connection with an invalid token, so the client can refresh it', async () => {
    await expect(connect('Bearer not-a-jwt')).rejects.toThrow('UNAUTHORIZED');
  });
});

describe('venue rooms (owner notifications)', () => {
  it('only lets the venue owner join', async () => {
    const guest = await connect();
    expect(await guest.emitWithAck('venue:join', { venueId })).toMatchObject({
      error: { code: 'UNAUTHORIZED' },
    });
    const asPlayer = await connect(player.authHeader);
    expect(await asPlayer.emitWithAck('venue:join', { venueId })).toMatchObject({
      error: { code: 'FORBIDDEN' },
    });
    const otherOwner = await createTestUser('OWNER');
    const asOtherOwner = await connect(otherOwner.authHeader);
    expect(await asOtherOwner.emitWithAck('venue:join', { venueId })).toMatchObject({
      error: { code: 'FORBIDDEN' },
    });
    const asOwner = await connect(owner.authHeader);
    expect(await asOwner.emitWithAck('venue:join', { venueId })).toEqual({ success: true });
  });

  it('tells the owner about a paid booking, and its cancellation', async () => {
    const ownerClient = await connect(owner.authHeader);
    await ownerClient.emitWithAck('venue:join', { venueId });
    const viewer = await connect();
    await viewer.emitWithAck('court:join', { courtId, date: tomorrow });
    const bookingId = await hold(18);

    khalti.initiate.mockResolvedValue({
      pidx: 'pidx-rt',
      paymentUrl: 'https://test-pay.khalti.com/?pidx=pidx-rt',
      expiresAt: new Date(Date.now() + 60 * 60_000),
      raw: {},
    });
    await request(app)
      .post('/api/payments/khalti/initiate')
      .set('Authorization', player.authHeader)
      .send({ bookingId })
      .expect(201);
    khalti.lookup.mockResolvedValue({
      pidx: 'pidx-rt',
      status: 'Completed',
      totalAmountPaisa: BOOKABLE_COURT_PRICE_PAISA,
      transactionId: 'txn-rt',
      raw: {},
    } satisfies KhaltiLookupResult);

    const confirmed = nextEvent(ownerClient, 'booking:confirmed');
    const slotBooked = nextEvent(viewer, 'slot:updated');
    await request(app)
      .post('/api/payments/khalti/verify')
      .set('Authorization', player.authHeader)
      .send({ pidx: 'pidx-rt' })
      .expect(200);

    expect(await confirmed).toEqual({
      bookingId,
      venueId,
      courtId,
      courtName: 'Court 1',
      startsAt: tomorrowAt(18).toISOString(),
      endsAt: tomorrowAt(19).toISOString(),
      pricePaisa: BOOKABLE_COURT_PRICE_PAISA,
    });
    expect(await slotBooked).toEqual({ courtId, date: tomorrow });

    // Verifying again changes nothing, so it announces nothing.
    const ownerEvents = recordEvents(ownerClient, 'booking:confirmed');
    await request(app)
      .post('/api/payments/khalti/verify')
      .set('Authorization', player.authHeader)
      .send({ pidx: 'pidx-rt' })
      .expect(200);
    await silence();
    expect(ownerEvents).toEqual([]);

    const cancelled = nextEvent(ownerClient, 'booking:cancelled');
    await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', player.authHeader)
      .expect(200);
    expect(await cancelled).toMatchObject({ bookingId, venueId });
  });

  it('does not tell the owner about a hold that was simply dropped', async () => {
    const ownerClient = await connect(owner.authHeader);
    await ownerClient.emitWithAck('venue:join', { venueId });
    const events = recordEvents(ownerClient, 'booking:cancelled');

    const bookingId = await hold(18);
    await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', player.authHeader)
      .expect(200);
    await silence();

    expect(events).toEqual([]);
  });
});
