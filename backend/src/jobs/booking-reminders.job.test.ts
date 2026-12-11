import { beforeEach, describe, expect, it, vi } from 'vitest';

import { BookingSource, BookingStatus } from '../generated/prisma/client.js';
import { prisma } from '../lib/prisma.js';
import { createBookableTestCourt, createTestUser } from '../test/helpers.js';
import { sendDueReminders } from './booking-reminders.job.js';

const mocks = vi.hoisted(() => ({ sendEmail: vi.fn() }));
vi.mock('../lib/mailer.js', () => ({ sendEmail: mocks.sendEmail }));

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
let courtId: string;
let playerId: string;
let playerEmail: string;

beforeEach(async () => {
  const owner = await createTestUser('OWNER');
  const player = await createTestUser('PLAYER');
  playerId = player.user.id;
  playerEmail = player.user.email;
  courtId = (await createBookableTestCourt(owner.user.id)).court.id;
  mocks.sendEmail.mockReset().mockResolvedValue(undefined);
});

/** A 20-minute booking `minutesAhead` from now (short, so the test bookings never overlap). */
function createBooking(
  minutesAhead: number,
  options: { status?: BookingStatus; createdMinutesAgo?: number; isWalkIn?: boolean } = {},
) {
  const { status = BookingStatus.CONFIRMED, createdMinutesAgo = DAY_MS / MINUTE_MS } = options;
  const startsAt = new Date(Date.now() + minutesAhead * MINUTE_MS);
  return prisma.booking.create({
    data: {
      courtId,
      userId: options.isWalkIn ? null : playerId,
      source: options.isWalkIn ? BookingSource.WALK_IN : BookingSource.ONLINE,
      customerName: options.isWalkIn ? 'Walk-in team' : null,
      startsAt,
      endsAt: new Date(startsAt.getTime() + 20 * MINUTE_MS),
      pricePaisa: 150000,
      status,
      holdExpiresAt: status === BookingStatus.PENDING ? new Date(Date.now() + 5 * MINUTE_MS) : null,
      createdAt: new Date(Date.now() - createdMinutesAgo * MINUTE_MS),
    },
  });
}

describe('sendDueReminders', () => {
  it('reminds confirmed player bookings starting within 2 hours, once', async () => {
    const due = await createBooking(90);
    const tooFar = await createBooking(180);
    await createBooking(30, { status: BookingStatus.PENDING });
    await createBooking(60, { isWalkIn: true });

    expect(await sendDueReminders()).toBe(1);
    await vi.waitFor(() => expect(mocks.sendEmail).toHaveBeenCalledTimes(1));
    expect(mocks.sendEmail.mock.calls[0]![0]).toMatchObject({
      to: playerEmail,
      subject: expect.stringMatching(/^Reminder:/),
    });

    // Second run: already claimed, nothing new.
    expect(await sendDueReminders()).toBe(0);
    expect(
      (await prisma.booking.findUniqueOrThrow({ where: { id: due.id } })).reminderSentAt,
    ).not.toBeNull();
    expect(
      (await prisma.booking.findUniqueOrThrow({ where: { id: tooFar.id } })).reminderSentAt,
    ).toBeNull();
  });

  it('skips bookings made inside the 2-hour window (the confirmation email was enough)', async () => {
    const late = await createBooking(90, { createdMinutesAgo: 10 });

    expect(await sendDueReminders()).toBe(0);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
    // Claimed anyway, so later runs don't look at it again.
    expect(
      (await prisma.booking.findUniqueOrThrow({ where: { id: late.id } })).reminderSentAt,
    ).not.toBeNull();
  });
});
