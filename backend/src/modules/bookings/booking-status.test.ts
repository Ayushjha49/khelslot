import { describe, expect, it } from 'vitest';

import { BookingStatus } from '../../generated/prisma/client.js';
import {
  canTransition,
  checkCancellation,
  getEffectiveStatus,
  getHoldExpiresAt,
} from './booking-status.js';

const NOW = new Date('2026-12-14T06:00:00Z');
const minutesFromNow = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
const hoursFromNow = (hours: number) => minutesFromNow(hours * 60);

describe('canTransition', () => {
  it('allows only the transitions of the state machine', () => {
    const allowed: [BookingStatus, BookingStatus][] = [
      ['PENDING', 'CONFIRMED'],
      ['PENDING', 'EXPIRED'],
      ['PENDING', 'CANCELLED'],
      ['CONFIRMED', 'CANCELLED'],
      ['CONFIRMED', 'COMPLETED'],
      ['EXPIRED', 'CONFIRMED'], // a late payment for a slot that is still free
    ];
    const statuses = Object.values(BookingStatus);
    for (const from of statuses) {
      for (const to of statuses) {
        const isAllowed = allowed.some(([a, b]) => a === from && b === to);
        expect(canTransition(from, to), `${from} → ${to}`).toBe(isAllowed);
      }
    }
  });
});

describe('getHoldExpiresAt', () => {
  it('is 10 minutes from now', () => {
    expect(getHoldExpiresAt(NOW)).toEqual(minutesFromNow(10));
  });
});

describe('getEffectiveStatus', () => {
  it('reports a lapsed hold as EXPIRED before the job has stored it', () => {
    const hold = { status: BookingStatus.PENDING, holdExpiresAt: minutesFromNow(-1) };
    expect(getEffectiveStatus(hold, NOW)).toBe('EXPIRED');
  });

  it('leaves a running hold and any other status alone', () => {
    expect(
      getEffectiveStatus({ status: BookingStatus.PENDING, holdExpiresAt: minutesFromNow(1) }, NOW),
    ).toBe('PENDING');
    expect(getEffectiveStatus({ status: BookingStatus.CONFIRMED, holdExpiresAt: null }, NOW)).toBe(
      'CONFIRMED',
    );
  });
});

describe('checkCancellation', () => {
  const confirmed = (startsAt: Date) => ({
    status: BookingStatus.CONFIRMED,
    holdExpiresAt: null,
    startsAt,
  });

  it('always lets a player release a running hold', () => {
    const hold = {
      status: BookingStatus.PENDING,
      holdExpiresAt: minutesFromNow(5),
      startsAt: hoursFromNow(1),
    };
    expect(checkCancellation(hold, NOW)).toEqual({ canCancel: true });
  });

  it('allows cancelling a confirmed booking up to 6 hours before it starts', () => {
    expect(checkCancellation(confirmed(hoursFromNow(6)), NOW).canCancel).toBe(true);
    expect(checkCancellation(confirmed(minutesFromNow(6 * 60 - 1)), NOW)).toMatchObject({
      canCancel: false,
      code: 'CANCELLATION_WINDOW_CLOSED',
    });
  });

  it('refuses final states and lapsed holds', () => {
    for (const status of [
      BookingStatus.COMPLETED,
      BookingStatus.EXPIRED,
      BookingStatus.CANCELLED,
    ]) {
      expect(
        checkCancellation({ status, holdExpiresAt: null, startsAt: hoursFromNow(24) }, NOW),
      ).toMatchObject({ canCancel: false, code: 'INVALID_TRANSITION' });
    }
    const lapsed = {
      status: BookingStatus.PENDING,
      holdExpiresAt: minutesFromNow(-1),
      startsAt: hoursFromNow(24),
    };
    expect(checkCancellation(lapsed, NOW)).toMatchObject({
      canCancel: false,
      code: 'INVALID_TRANSITION',
    });
  });
});
