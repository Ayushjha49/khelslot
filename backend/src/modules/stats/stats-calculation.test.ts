import { describe, expect, it } from 'vitest';

import {
  fillDailySeries,
  fillHourlySeries,
  getTrailingDates,
  pickBusiestHours,
  sumDays,
  sumOpenMinutes,
  toOccupancyPercent,
} from './stats-calculation.js';

describe('getTrailingDates', () => {
  it('lists the dates ending at the given one, oldest first, across a month end', () => {
    expect(getTrailingDates('2027-01-02', 4)).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
  });
});

describe('fillDailySeries', () => {
  it('keeps the order of the dates and fills empty days with zeros', () => {
    const row = { date: '2026-12-11', bookings: 2, revenuePaisa: 300000, bookedMinutes: 120 };
    expect(fillDailySeries(['2026-12-10', '2026-12-11'], [row])).toEqual([
      { date: '2026-12-10', bookings: 0, revenuePaisa: 0, bookedMinutes: 0 },
      row,
    ]);
  });
});

describe('fillHourlySeries and pickBusiestHours', () => {
  const hourly = fillHourlySeries([
    { hour: 18, bookings: 5 },
    { hour: 7, bookings: 2 },
    { hour: 19, bookings: 5 },
  ]);

  it('returns all 24 hours', () => {
    expect(hourly).toHaveLength(24);
    expect(hourly[0]).toEqual({ hour: 0, bookings: 0 });
    expect(hourly[18]).toEqual({ hour: 18, bookings: 5 });
  });

  it('picks the busiest hours, earlier hour first on a tie, never an empty hour', () => {
    expect(pickBusiestHours(hourly, 3).map((row) => row.hour)).toEqual([18, 19, 7]);
    expect(pickBusiestHours(hourly, 10)).toHaveLength(3);
  });
});

describe('sumDays', () => {
  it('adds up bookings and revenue', () => {
    const day = (bookings: number, revenuePaisa: number) => ({
      date: 'x',
      bookings,
      revenuePaisa,
      bookedMinutes: 0,
    });
    expect(sumDays([day(1, 120000), day(2, 330000)])).toEqual({
      bookings: 3,
      revenuePaisa: 450000,
    });
    expect(sumDays([])).toEqual({ bookings: 0, revenuePaisa: 0 });
  });
});

describe('sumOpenMinutes', () => {
  it('uses each date’s weekday hours, and closed days add nothing', () => {
    // 2026-12-13 is a Sunday (0), 2026-12-14 a Monday (1).
    const court = {
      operatingHours: [
        { dayOfWeek: 0, openMinute: 360, closeMinute: 1320 }, // 16 h
        { dayOfWeek: 2, openMinute: 360, closeMinute: 600 },
      ],
    };
    expect(sumOpenMinutes([court, court], ['2026-12-13', '2026-12-14'])).toBe(2 * 16 * 60);
  });
});

describe('toOccupancyPercent', () => {
  it('rounds to one decimal and is 0 when nothing was open', () => {
    expect(toOccupancyPercent(60, 960)).toBe(6.3);
    expect(toOccupancyPercent(0, 0)).toBe(0);
  });
});
