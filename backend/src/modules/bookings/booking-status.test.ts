import { describe, expect, it } from 'vitest';

import { BookingSource, BookingStatus } from '../../generated/prisma/client.js';
import {
  canTransition,
  checkAttendanceMarking,
  checkCancellation,
  checkWalkInCancellation,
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
      ['CONFIRMED', 'NO_SHOW'],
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
    expect(checkCancellation(hold, NOW)).toEqual({ isAllowed: true });
  });

  it('allows cancelling a confirmed booking up to 6 hours before it starts', () => {
    expect(checkCancellation(confirmed(hoursFromNow(6)), NOW).isAllowed).toBe(true);
    expect(checkCancellation(confirmed(minutesFromNow(6 * 60 - 1)), NOW)).toMatchObject({
      isAllowed: false,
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
      ).toMatchObject({ isAllowed: false, code: 'INVALID_TRANSITION' });
    }
    const lapsed = {
      status: BookingStatus.PENDING,
      holdExpiresAt: minutesFromNow(-1),
      startsAt: hoursFromNow(24),
    };
    expect(checkCancellation(lapsed, NOW)).toMatchObject({
      isAllowed: false,
      code: 'INVALID_TRANSITION',
    });
  });
});

describe('checkAttendanceMarking', () => {
  const confirmed = (startsAt: Date) => ({
    status: BookingStatus.CONFIRMED,
    holdExpiresAt: null,
    startsAt,
  });

  it('lets the owner mark a confirmed booking once it has started', () => {
    expect(checkAttendanceMarking(confirmed(NOW), 'COMPLETED', NOW)).toEqual({ isAllowed: true });
    expect(checkAttendanceMarking(confirmed(hoursFromNow(-3)), 'NO_SHOW', NOW)).toEqual({
      isAllowed: true,
    });
  });

  it('refuses before the start time', () => {
    expect(checkAttendanceMarking(confirmed(minutesFromNow(1)), 'NO_SHOW', NOW)).toMatchObject({
      isAllowed: false,
      code: 'BOOKING_NOT_STARTED',
    });
  });

  it('refuses anything that is not confirmed, including a lapsed hold', () => {
    for (const status of ['COMPLETED', 'NO_SHOW', 'CANCELLED', 'EXPIRED'] as const) {
      expect(
        checkAttendanceMarking(
          { status, holdExpiresAt: null, startsAt: hoursFromNow(-1) },
          'COMPLETED',
          NOW,
        ),
      ).toMatchObject({ isAllowed: false, code: 'INVALID_TRANSITION' });
    }
    const lapsedHold = {
      status: BookingStatus.PENDING,
      holdExpiresAt: minutesFromNow(-70),
      startsAt: hoursFromNow(-1),
    };
    expect(checkAttendanceMarking(lapsedHold, 'NO_SHOW', NOW)).toMatchObject({
      isAllowed: false,
      code: 'INVALID_TRANSITION',
    });
  });
});

describe('checkWalkInCancellation', () => {
  const walkIn = (startsAt: Date) => ({
    status: BookingStatus.CONFIRMED,
    holdExpiresAt: null,
    startsAt,
    source: BookingSource.WALK_IN,
  });

  it('lets the owner cancel a walk-in until it starts', () => {
    expect(checkWalkInCancellation(walkIn(minutesFromNow(1)), NOW)).toEqual({ isAllowed: true });
    expect(checkWalkInCancellation(walkIn(NOW), NOW)).toMatchObject({
      isAllowed: false,
      code: 'BOOKING_STARTED',
    });
  });

  it('refuses online bookings and finished ones', () => {
    expect(
      checkWalkInCancellation({ ...walkIn(hoursFromNow(5)), source: BookingSource.ONLINE }, NOW),
    ).toMatchObject({ isAllowed: false, code: 'NOT_A_WALK_IN' });
    expect(
      checkWalkInCancellation({ ...walkIn(hoursFromNow(5)), status: BookingStatus.NO_SHOW }, NOW),
    ).toMatchObject({ isAllowed: false, code: 'INVALID_TRANSITION' });
  });
});
