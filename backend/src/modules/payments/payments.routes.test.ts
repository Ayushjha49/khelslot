import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { app } from '../../app.js';
import { BookingStatus, PaymentStatus } from '../../generated/prisma/client.js';
import { KhaltiError, type KhaltiLookupResult } from '../../lib/khalti.js';
import { prisma } from '../../lib/prisma.js';
import { addDays, getKathmanduDate, kathmanduDateTimeToUtc } from '../../lib/time.js';
import {
  BOOKABLE_COURT_PRICE_PAISA,
  createBookableTestCourt,
  createTestUser,
} from '../../test/helpers.js';

// A stand-in for Khalti: tests decide what "Khalti" answers. KhaltiError and the config check stay real.
const khalti = vi.hoisted(() => ({ initiate: vi.fn(), lookup: vi.fn() }));
vi.mock('../../lib/khalti.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/khalti.js')>()),
  initiateKhaltiPayment: khalti.initiate,
  lookupKhaltiPayment: khalti.lookup,
}));

const HOUR_MS = 60 * 60_000;
const tomorrow = addDays(getKathmanduDate(new Date()), 1);
const tomorrowAt = (hour: number) => kathmanduDateTimeToUtc(tomorrow, hour * 60);

let courtId: string;
let player: Awaited<ReturnType<typeof createTestUser>>;
let pidxCounter = 0;

beforeEach(async () => {
  const owner = await createTestUser('OWNER');
  player = await createTestUser('PLAYER');
  courtId = (await createBookableTestCourt(owner.user.id)).court.id;

  khalti.initiate.mockReset().mockImplementation(async () => {
    pidxCounter += 1;
    const pidx = `pidx-${pidxCounter}`;
    return {
      pidx,
      paymentUrl: `https://test-pay.khalti.com/?pidx=${pidx}`,
      expiresAt: new Date(Date.now() + HOUR_MS),
      raw: { pidx },
    };
  });
  khalti.lookup.mockReset();
});

function lookupAnswer(
  pidx: string,
  status: string,
  totalAmountPaisa = BOOKABLE_COURT_PRICE_PAISA,
): KhaltiLookupResult {
  return {
    pidx,
    status,
    totalAmountPaisa,
    transactionId: status === 'Completed' ? `txn-${pidx}` : null,
    raw: { pidx, status, total_amount: totalAmountPaisa },
  };
}

async function holdAt(hour: number, authHeader = player.authHeader): Promise<string> {
  const res = await request(app)
    .post('/api/bookings')
    .set('Authorization', authHeader)
    .send({ courtId, startsAt: tomorrowAt(hour).toISOString() });
  expect(res.status).toBe(201);
  return res.body.data.booking.id;
}

function initiate(bookingId: string, authHeader = player.authHeader) {
  return request(app)
    .post('/api/payments/khalti/initiate')
    .set('Authorization', authHeader)
    .send({ bookingId });
}

function verify(pidx: string, authHeader = player.authHeader) {
  return request(app)
    .post('/api/payments/khalti/verify')
    .set('Authorization', authHeader)
    .send({ pidx });
}

/** Hold a slot and start paying; returns the booking id and Khalti's pidx. */
async function holdAndInitiate(hour = 18) {
  const bookingId = await holdAt(hour);
  const res = await initiate(bookingId);
  expect(res.status).toBe(201);
  return { bookingId, pidx: res.body.data.pidx as string };
}

const bookingStatus = async (id: string) =>
  (await prisma.booking.findUniqueOrThrow({ where: { id } })).status;
const paymentOf = (pidx: string) => prisma.payment.findUniqueOrThrow({ where: { pidx } });

describe('POST /api/payments/khalti/initiate', () => {
  it('asks Khalti for a link for the stored price and records the attempt', async () => {
    const bookingId = await holdAt(18);

    const res = await initiate(bookingId);

    expect(res.status).toBe(201);
    expect(res.body.data.paymentUrl).toMatch(/^https:\/\/test-pay\.khalti\.com\/\?pidx=/);
    const payment = await paymentOf(res.body.data.pidx);
    expect(payment).toMatchObject({
      bookingId,
      amountPaisa: BOOKABLE_COURT_PRICE_PAISA,
      status: PaymentStatus.INITIATED,
    });
    expect(khalti.initiate).toHaveBeenCalledWith(
      expect.objectContaining({
        amountPaisa: BOOKABLE_COURT_PRICE_PAISA,
        returnUrl: 'http://localhost:5173/payment/callback',
        websiteUrl: 'http://localhost:5173',
        purchaseOrderId: payment.id,
        customerInfo: expect.objectContaining({ email: player.user.email }),
      }),
    );
  });

  it('reuses the open link when "Pay" is clicked again', async () => {
    const bookingId = await holdAt(18);
    const first = await initiate(bookingId);
    const second = await initiate(bookingId);

    expect(second.body.data.pidx).toBe(first.body.data.pidx);
    expect(khalti.initiate).toHaveBeenCalledTimes(1);
  });

  it('refuses bookings that are not a running hold of this player', async () => {
    const bookingId = await holdAt(18);
    const other = await createTestUser('PLAYER');
    expect((await initiate(bookingId, other.authHeader)).status).toBe(403);
    const owner = await createTestUser('OWNER');
    expect((await initiate(bookingId, owner.authHeader)).status).toBe(403);

    await prisma.booking.update({
      where: { id: bookingId },
      data: { holdExpiresAt: new Date(Date.now() - 1000) },
    });
    const lapsed = await initiate(bookingId);
    expect(lapsed.status).toBe(409);
    expect(lapsed.body.error.code).toBe('BOOKING_NOT_PAYABLE');

    await prisma.booking.update({
      where: { id: bookingId },
      data: { status: BookingStatus.CONFIRMED },
    });
    expect((await initiate(bookingId)).body.error.code).toBe('ALREADY_PAID');
  });

  it('answers 502 and stores nothing when Khalti fails', async () => {
    khalti.initiate.mockRejectedValue(new KhaltiError('boom', 500));
    const bookingId = await holdAt(18);

    const res = await initiate(bookingId);

    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('PAYMENT_PROVIDER_ERROR');
    expect(await prisma.payment.count()).toBe(0);
  });
});

describe('POST /api/payments/khalti/verify', () => {
  it('confirms the booking when Khalti says Completed for the right amount', async () => {
    const { bookingId, pidx } = await holdAndInitiate();
    khalti.lookup.mockResolvedValue(lookupAnswer(pidx, 'Completed'));

    const res = await verify(pidx);

    expect(res.status).toBe(200);
    expect(res.body.data.payment).toMatchObject({
      status: 'COMPLETED',
      transactionId: `txn-${pidx}`,
    });
    expect(res.body.data.booking).toMatchObject({ id: bookingId, status: 'CONFIRMED' });
    expect(khalti.lookup).toHaveBeenCalledWith(pidx);
  });

  it('is idempotent: a second verify does not ask Khalti or change anything', async () => {
    const { pidx } = await holdAndInitiate();
    khalti.lookup.mockResolvedValue(lookupAnswer(pidx, 'Completed'));

    await verify(pidx);
    const again = await verify(pidx);

    expect(again.status).toBe(200);
    expect(again.body.data.payment.status).toBe('COMPLETED');
    expect(khalti.lookup).toHaveBeenCalledTimes(1);
  });

  it('settles once when several verifies arrive at the same moment', async () => {
    const { bookingId, pidx } = await holdAndInitiate();
    khalti.lookup.mockResolvedValue(lookupAnswer(pidx, 'Completed'));

    const responses = await Promise.all(Array.from({ length: 5 }, () => verify(pidx)));

    for (const res of responses) {
      expect(res.status).toBe(200);
      expect(res.body.data.payment.status).toBe('COMPLETED');
    }
    expect(await bookingStatus(bookingId)).toBe('CONFIRMED');
  });

  it('never confirms when the paid amount differs from the price', async () => {
    const { bookingId, pidx } = await holdAndInitiate();
    khalti.lookup.mockResolvedValue(lookupAnswer(pidx, 'Completed', 100));

    const res = await verify(pidx);

    expect(res.body.data.payment.status).toBe('REFUND_REQUIRED');
    expect(await bookingStatus(bookingId)).toBe('PENDING');
  });

  it('keeps the hold running when the player cancelled on Khalti', async () => {
    const { bookingId, pidx } = await holdAndInitiate();
    khalti.lookup.mockResolvedValue(lookupAnswer(pidx, 'User canceled'));

    const res = await verify(pidx);

    expect(res.body.data.payment.status).toBe('CANCELLED');
    expect(res.body.data.booking.status).toBe('PENDING');
    // A new attempt gets a fresh link.
    const retry = await initiate(bookingId);
    expect(retry.body.data.pidx).not.toBe(pidx);
  });

  it('marks an expired link FAILED', async () => {
    const { pidx } = await holdAndInitiate();
    khalti.lookup.mockResolvedValue(lookupAnswer(pidx, 'Expired'));
    expect((await verify(pidx)).body.data.payment.status).toBe('FAILED');
  });

  it('changes nothing while Khalti says Pending, and settles on a later check', async () => {
    const { bookingId, pidx } = await holdAndInitiate();
    khalti.lookup.mockResolvedValue(lookupAnswer(pidx, 'Pending'));

    const pending = await verify(pidx);
    expect(pending.body.data.payment.status).toBe('INITIATED');
    expect(await bookingStatus(bookingId)).toBe('PENDING');

    khalti.lookup.mockResolvedValue(lookupAnswer(pidx, 'Completed'));
    expect((await verify(pidx)).body.data.booking.status).toBe('CONFIRMED');
  });

  it('confirms a late payment if the slot is still free', async () => {
    const { bookingId, pidx } = await holdAndInitiate();
    await prisma.booking.update({
      where: { id: bookingId },
      data: { status: BookingStatus.EXPIRED, holdExpiresAt: new Date(Date.now() - 60_000) },
    });
    khalti.lookup.mockResolvedValue(lookupAnswer(pidx, 'Completed'));

    const res = await verify(pidx);

    expect(res.body.data.payment.status).toBe('COMPLETED');
    expect(res.body.data.booking.status).toBe('CONFIRMED');
  });

  it('flags a late payment for refund if someone else took the slot', async () => {
    const { bookingId, pidx } = await holdAndInitiate();
    await prisma.booking.update({
      where: { id: bookingId },
      data: { holdExpiresAt: new Date(Date.now() - 60_000) },
    });
    // Another player books the freed slot (this also expires our lapsed hold).
    const other = await createTestUser('PLAYER');
    const otherBookingId = await holdAt(18, other.authHeader);
    khalti.lookup.mockResolvedValue(lookupAnswer(pidx, 'Completed'));

    const res = await verify(pidx);

    expect(res.body.data.payment.status).toBe('REFUND_REQUIRED');
    expect(res.body.data.booking.status).toBe('EXPIRED');
    expect(await bookingStatus(otherBookingId)).toBe('PENDING'); // untouched
  });

  it('flags a payment for a booking the player cancelled', async () => {
    const { bookingId, pidx } = await holdAndInitiate();
    await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', player.authHeader);
    khalti.lookup.mockResolvedValue(lookupAnswer(pidx, 'Completed'));

    expect((await verify(pidx)).body.data.payment.status).toBe('REFUND_REQUIRED');
    expect(await bookingStatus(bookingId)).toBe('CANCELLED');
  });

  it('answers 502 and keeps the attempt open when Khalti cannot be reached', async () => {
    const { pidx } = await holdAndInitiate();
    khalti.lookup.mockRejectedValue(new KhaltiError('timeout', null));

    const res = await verify(pidx);

    expect(res.status).toBe(502);
    expect((await paymentOf(pidx)).status).toBe('INITIATED');
  });

  it('only lets the payer verify, and 404s an unknown pidx', async () => {
    const { pidx } = await holdAndInitiate();
    const other = await createTestUser('PLAYER');
    expect((await verify(pidx, other.authHeader)).status).toBe(403);
    expect((await verify('no-such-pidx')).status).toBe(404);
    expect(khalti.lookup).not.toHaveBeenCalled();
  });
});

describe('cancelling a paid booking', () => {
  it('marks its payment REFUND_REQUIRED', async () => {
    const { bookingId, pidx } = await holdAndInitiate(20);
    khalti.lookup.mockResolvedValue(lookupAnswer(pidx, 'Completed'));
    await verify(pidx);

    const res = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', player.authHeader);

    expect(res.body.data.booking.status).toBe('CANCELLED');
    expect((await paymentOf(pidx)).status).toBe('REFUND_REQUIRED');
  });
});
