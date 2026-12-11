import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { app } from '../../app.js';
import { BookingStatus } from '../../generated/prisma/client.js';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';
import { addDays, getKathmanduDate, kathmanduDateTimeToUtc } from '../../lib/time.js';
import {
  BOOKABLE_COURT_PRICE_PAISA,
  createBookableTestCourt,
  createTestUser,
} from '../../test/helpers.js';

// Booking emails, end to end through the real endpoints. The mailer and Khalti are stand-ins,
// so the tests can see which emails were sent and nothing leaves the machine.
const mocks = vi.hoisted(() => ({ sendEmail: vi.fn(), initiate: vi.fn(), lookup: vi.fn() }));
vi.mock('../../lib/mailer.js', () => ({ sendEmail: mocks.sendEmail }));
vi.mock('../../lib/khalti.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/khalti.js')>()),
  initiateKhaltiPayment: mocks.initiate,
  lookupKhaltiPayment: mocks.lookup,
}));

const tomorrow = addDays(getKathmanduDate(new Date()), 1);
const tomorrowAt = (hour: number) => kathmanduDateTimeToUtc(tomorrow, hour * 60);

let courtId: string;
let owner: Awaited<ReturnType<typeof createTestUser>>;
let player: Awaited<ReturnType<typeof createTestUser>>;

beforeEach(async () => {
  owner = await createTestUser('OWNER');
  player = await createTestUser('PLAYER');
  courtId = (await createBookableTestCourt(owner.user.id)).court.id;
  mocks.sendEmail.mockReset().mockResolvedValue(undefined);
  mocks.initiate.mockReset().mockResolvedValue({
    pidx: 'pidx-1',
    paymentUrl: 'https://test-pay.khalti.com/?pidx=pidx-1',
    expiresAt: new Date(Date.now() + 60 * 60_000),
    raw: {},
  });
  mocks.lookup.mockReset().mockResolvedValue({
    pidx: 'pidx-1',
    status: 'Completed',
    totalAmountPaisa: BOOKABLE_COURT_PRICE_PAISA,
    transactionId: 'txn-1',
    raw: {},
  });
});

async function holdAt(hour: number): Promise<string> {
  const res = await request(app)
    .post('/api/bookings')
    .set('Authorization', player.authHeader)
    .send({ courtId, startsAt: tomorrowAt(hour).toISOString() });
  expect(res.status).toBe(201);
  return res.body.data.booking.id;
}

async function holdAndPay(hour = 18) {
  const bookingId = await holdAt(hour);
  await request(app)
    .post('/api/payments/khalti/initiate')
    .set('Authorization', player.authHeader)
    .send({ bookingId })
    .expect(201);
  const res = await request(app)
    .post('/api/payments/khalti/verify')
    .set('Authorization', player.authHeader)
    .send({ pidx: 'pidx-1' });
  return { bookingId, res };
}

const recipients = () => mocks.sendEmail.mock.calls.map(([message]) => message.to as string);

describe('booking emails', () => {
  it('emails the player and the owner when a payment confirms a booking', async () => {
    const { res } = await holdAndPay();

    expect(res.status).toBe(200);
    // Fire-and-forget: the response doesn't wait for the emails, so wait for them here.
    await vi.waitFor(() => expect(mocks.sendEmail).toHaveBeenCalledTimes(2));
    expect(recipients().sort()).toEqual([owner.user.email, player.user.email].sort());
    expect(mocks.sendEmail.mock.calls[0]![0].subject).toMatch(/confirmed|New paid booking/);
  });

  it('still confirms the booking when the mail server is down', async () => {
    mocks.sendEmail.mockRejectedValue(new Error('SMTP down'));
    const errorLog = vi.spyOn(logger, 'error');

    const { bookingId, res } = await holdAndPay();

    expect(res.status).toBe(200);
    expect(res.body.data.booking.status).toBe(BookingStatus.CONFIRMED);
    await vi.waitFor(() =>
      expect(errorLog).toHaveBeenCalledWith(
        {
          err: expect.any(AggregateError),
          label: `confirmation emails for booking ${bookingId}`,
        },
        'notification failed',
      ),
    );
    errorLog.mockRestore();
  });

  it('emails both sides when a player cancels a paid booking', async () => {
    const { bookingId } = await holdAndPay();
    await vi.waitFor(() => expect(mocks.sendEmail).toHaveBeenCalledTimes(2));
    mocks.sendEmail.mockClear();

    await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', player.authHeader)
      .expect(200);

    await vi.waitFor(() => expect(mocks.sendEmail).toHaveBeenCalledTimes(2));
    expect(recipients().sort()).toEqual([owner.user.email, player.user.email].sort());
    expect(mocks.sendEmail.mock.calls[0]![0].subject).toMatch(/^Booking cancelled/);
  });

  it('sends nothing when a player drops an unpaid hold', async () => {
    const bookingId = await holdAt(19);

    await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', player.authHeader)
      .expect(200);

    // Give a stray fire-and-forget a moment to show up before asserting it didn't.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mocks.sendEmail).not.toHaveBeenCalled();
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } })).status).toBe(
      BookingStatus.CANCELLED,
    );
  });
});
