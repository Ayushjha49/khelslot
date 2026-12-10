import { describe, expect, it } from 'vitest';

import {
  addDays,
  getDayOfWeek,
  getKathmanduDate,
  getKathmanduMinuteOfDay,
  getKathmanduDayWindow,
  kathmanduDateTimeToUtc,
} from './time.js';

describe('Kathmandu time helpers', () => {
  it('converts a Kathmandu wall-clock time to UTC (UTC+05:45)', () => {
    expect(kathmanduDateTimeToUtc('2026-12-10', 18 * 60).toISOString()).toBe(
      '2026-12-10T12:15:00.000Z',
    );
    // Before 05:45 local time it is still the previous day in UTC.
    expect(kathmanduDateTimeToUtc('2026-12-10', 60).toISOString()).toBe('2026-12-09T19:15:00.000Z');
  });

  it('knows the Kathmandu date when UTC is still on the previous day', () => {
    // 20:00 UTC on the 9th = 01:45 on the 10th in Kathmandu.
    expect(getKathmanduDate(new Date('2026-12-09T20:00:00Z'))).toBe('2026-12-10');
    expect(getKathmanduDate(new Date('2026-12-09T18:14:59Z'))).toBe('2026-12-09');
  });

  it('gives the UTC window of a whole Kathmandu day', () => {
    const window = getKathmanduDayWindow('2026-12-10');
    expect(window.startsAt.toISOString()).toBe('2026-12-09T18:15:00.000Z');
    expect(window.endsAt.toISOString()).toBe('2026-12-10T18:15:00.000Z');
  });

  it('gives the weekday of a date (0 = Sunday)', () => {
    expect(getDayOfWeek('2026-12-13')).toBe(0);
    expect(getDayOfWeek('2026-12-14')).toBe(1);
    expect(getDayOfWeek('2026-12-19')).toBe(6);
  });

  it('adds days across month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('rejects malformed and impossible dates', () => {
    expect(() => getDayOfWeek('2026-1-5')).toThrow();
    expect(() => getDayOfWeek('2026-13-01')).toThrow();
  });
});

describe('getKathmanduMinuteOfDay', () => {
  it('reads the Kathmandu wall clock, across the UTC date line', () => {
    expect(getKathmanduMinuteOfDay(new Date('2026-12-10T12:15:00Z'))).toBe(18 * 60);
    // 20:00 UTC on the 9th is already 01:45 on the 10th in Kathmandu.
    expect(getKathmanduMinuteOfDay(new Date('2026-12-09T20:00:00Z'))).toBe(105);
  });
});
