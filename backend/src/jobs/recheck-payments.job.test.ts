import { beforeEach, describe, expect, it, vi } from 'vitest';

import { BookingStatus, PaymentStatus } from '../generated/prisma/client.js';
import { prisma } from '../lib/prisma.js';
import {
  BOOKABLE_COURT_PRICE_PAISA,
  createBookableTestCourt,
  createTestUser,
} from '../test/helpers.js';
import { recheckUnverifiedPayments } from './recheck-payments.job.js';

const mocks = vi.hoisted(() => ({ sendEmail: vi.fn(), lookup: vi.fn() }));
vi.mock('../lib/mailer.js', () => ({ sendEmail: mocks.sendEmail }));
vi.mock('../lib/khalti.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/khalti.js')>()),
  lookupKhaltiPayment: mocks.lookup,
}));

const MINUTE_MS = 60_000;
let courtId: string;
let playerId: string;

beforeEach(async () => {
  const owner = await createTestUser('OWNER');
  playerId = (await createTestUser('PLAYER')).user.id;
  courtId = (await createBookableTestCourt(owner.user.id)).court.id;
  mocks.sendEmail.mockReset().mockResolvedValue(undefined);
  mocks.lookup.mockReset().mockImplementation(async (pidx: string) => ({
    pidx,
    status: 'Completed',
    totalAmountPaisa: BOOKABLE_COURT_PRICE_PAISA,
    transactionId: `txn-${pidx}`,
    raw: {},
  }));
});

/** A hold `hoursAhead` from now with a payment link created `createdMinutesAgo`. */
async function holdWithPayment(hoursAhead: number, pidx: string, createdMinutesAgo: number) {
  const startsAt = new Date(Date.now() + hoursAhead * 60 * MINUTE_MS);
  const booking = await prisma.booking.create({
    data: {
      courtId,
      userId: playerId,
      startsAt,
      endsAt: new Date(startsAt.getTime() + 60 * MINUTE_MS),
      pricePaisa: BOOKABLE_COURT_PRICE_PAISA,
      status: BookingStatus.PENDING,
      holdExpiresAt: new Date(Date.now() + 5 * MINUTE_MS),
    },
  });
  await prisma.payment.create({
    data: {
      bookingId: booking.id,
      pidx,
      amountPaisa: BOOKABLE_COURT_PRICE_PAISA,
      createdAt: new Date(Date.now() - createdMinutesAgo * MINUTE_MS),
    },
  });
  return booking.id;
}

describe('recheckUnverifiedPayments', () => {
  it('settles payments nobody verified, but leaves fresh ones to the player', async () => {
    const forgotten = await holdWithPayment(24, 'pidx-old', 10);
    const fresh = await holdWithPayment(25, 'pidx-new', 1);

    expect(await recheckUnverifiedPayments()).toBe(1);

    expect(mocks.lookup).toHaveBeenCalledExactlyOnceWith('pidx-old');
    const statusOf = async (id: string) =>
      (await prisma.booking.findUniqueOrThrow({ where: { id } })).status;
    expect(await statusOf(forgotten)).toBe(BookingStatus.CONFIRMED);
    expect(await statusOf(fresh)).toBe(BookingStatus.PENDING);
    expect((await prisma.payment.findUniqueOrThrow({ where: { pidx: 'pidx-old' } })).status).toBe(
      PaymentStatus.COMPLETED,
    );
    // Same path as verify: the player and the owner get their confirmation emails.
    await vi.waitFor(() => expect(mocks.sendEmail).toHaveBeenCalledTimes(2));

    // Settled payments drop out of the list.
    mocks.lookup.mockClear();
    expect(await recheckUnverifiedPayments()).toBe(0);
  });

  it('records an expired link as FAILED and keeps going when one lookup throws', async () => {
    await holdWithPayment(24, 'pidx-broken', 20);
    await holdWithPayment(25, 'pidx-expired', 10);
    mocks.lookup.mockImplementation(async (pidx: string) => {
      if (pidx === 'pidx-broken') throw new Error('network down');
      return { pidx, status: 'Expired', totalAmountPaisa: 0, transactionId: null, raw: {} };
    });
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(await recheckUnverifiedPayments()).toBe(2);

    expect(
      (await prisma.payment.findUniqueOrThrow({ where: { pidx: 'pidx-expired' } })).status,
    ).toBe(PaymentStatus.FAILED);
    expect(errorLog).toHaveBeenCalledWith(
      '[recheck-payments] pidx pidx-broken failed',
      expect.any(Error),
    );
    errorLog.mockRestore();
  });
});
