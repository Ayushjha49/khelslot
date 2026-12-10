import { describe, expect, it } from 'vitest';

import { validateCourtSchedule } from './court-schedule.js';
import type { CourtScheduleInput } from './courts.schema.js';

const h = (hours: number) => hours * 60; // h(17) = 1020, readable times in tests
const SLOT = 60;

/** Open every day 06:00–22:00, normal / peak / normal like the seed data. */
function seedLikeSchedule(): CourtScheduleInput {
  return {
    operatingHours: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
      dayOfWeek,
      openMinute: h(6),
      closeMinute: h(22),
    })),
    pricingRules: [
      { dayOfWeek: null, startMinute: h(6), endMinute: h(17), pricePaisa: 120000 },
      { dayOfWeek: null, startMinute: h(17), endMinute: h(21), pricePaisa: 160000 },
      { dayOfWeek: null, startMinute: h(21), endMinute: h(22), pricePaisa: 120000 },
    ],
  };
}

describe('validateCourtSchedule', () => {
  it('accepts a full day priced exactly once (the seed schedule)', () => {
    expect(validateCourtSchedule(seedLikeSchedule(), SLOT)).toEqual([]);
  });

  it('accepts day-specific prices for a day with different hours', () => {
    const schedule: CourtScheduleInput = {
      operatingHours: [
        { dayOfWeek: 1, openMinute: h(6), closeMinute: h(22) },
        { dayOfWeek: 6, openMinute: h(8), closeMinute: h(20) }, // Saturday: shorter day
      ],
      pricingRules: [
        { dayOfWeek: 1, startMinute: h(6), endMinute: h(22), pricePaisa: 120000 },
        { dayOfWeek: 6, startMinute: h(8), endMinute: h(20), pricePaisa: 180000 },
      ],
    };
    expect(validateCourtSchedule(schedule, SLOT)).toEqual([]);
  });

  it('treats a missing day as closed (no error)', () => {
    const schedule = seedLikeSchedule();
    schedule.operatingHours = schedule.operatingHours.filter((hours) => hours.dayOfWeek !== 0);
    expect(validateCourtSchedule(schedule, SLOT)).toEqual([]);
  });

  it('rejects the same day twice', () => {
    const schedule = seedLikeSchedule();
    schedule.operatingHours.push({ dayOfWeek: 2, openMinute: h(7), closeMinute: h(21) });
    expect(validateCourtSchedule(schedule, SLOT)).toContain(
      'Tuesday: opening hours are given twice',
    );
  });

  it('rejects a day shorter than one slot', () => {
    const schedule: CourtScheduleInput = {
      operatingHours: [{ dayOfWeek: 1, openMinute: h(6), closeMinute: h(6) + 30 }],
      pricingRules: [{ dayOfWeek: 1, startMinute: h(6), endMinute: h(6) + 30, pricePaisa: 120000 }],
    };
    // Covered by the whole-number-of-slots rule: 30 minutes is not a whole 60-minute slot.
    expect(validateCourtSchedule(schedule, SLOT)).toEqual([
      'Monday: 06:00–06:30 is not a whole number of 60-minute slots',
    ]);
  });

  it('rejects a gap: open minutes without a price', () => {
    const schedule = seedLikeSchedule();
    schedule.pricingRules.splice(1, 1); // remove the 17:00–21:00 peak rule
    const errors = validateCourtSchedule(schedule, SLOT);
    expect(errors).toContain('Sunday: no price for 17:00–21:00');
    expect(errors).toHaveLength(7); // the same gap on every open day
  });

  it('rejects a gap at the end of the day', () => {
    const schedule = seedLikeSchedule();
    schedule.pricingRules.pop(); // remove 21:00–22:00
    expect(validateCourtSchedule(schedule, SLOT)).toContain('Monday: no price for 21:00–22:00');
  });

  it('rejects overlapping prices, including an "every day" rule overlapping a one-day rule', () => {
    const schedule = seedLikeSchedule();
    schedule.pricingRules.push({
      dayOfWeek: 6,
      startMinute: h(18),
      endMinute: h(20),
      pricePaisa: 200000,
    });
    expect(validateCourtSchedule(schedule, SLOT)).toEqual([
      'Saturday: price 18:00–20:00 overlaps another price before 21:00',
    ]);
  });

  it('rejects a price outside opening hours', () => {
    const schedule = seedLikeSchedule();
    schedule.pricingRules[2] = {
      dayOfWeek: null,
      startMinute: h(21),
      endMinute: h(23),
      pricePaisa: 120000,
    };
    expect(validateCourtSchedule(schedule, SLOT)).toContain(
      'Friday: price 21:00–23:00 is outside opening hours 06:00–22:00',
    );
  });

  it('rejects a day-specific price on a closed day', () => {
    const schedule = seedLikeSchedule();
    schedule.operatingHours = schedule.operatingHours.filter((hours) => hours.dayOfWeek !== 0);
    schedule.pricingRules.push({ dayOfWeek: 0, startMinute: h(6), endMinute: h(9), pricePaisa: 1 });
    expect(validateCourtSchedule(schedule, SLOT)).toContain(
      'Sunday: has a price but the court is closed that day',
    );
  });

  it('allows prices that touch end-to-start (17:00 end, 17:00 start is not an overlap)', () => {
    // Intervals are half-open [start, end): the minute at `end` belongs to the next rule.
    const schedule: CourtScheduleInput = {
      operatingHours: [{ dayOfWeek: 3, openMinute: h(6), closeMinute: h(8) }],
      pricingRules: [
        { dayOfWeek: 3, startMinute: h(6), endMinute: h(7), pricePaisa: 100000 },
        { dayOfWeek: 3, startMinute: h(7), endMinute: h(8), pricePaisa: 100000 },
      ],
    };
    expect(validateCourtSchedule(schedule, SLOT)).toEqual([]);
  });
});

describe('validateCourtSchedule: slot grid', () => {
  it('rejects a price boundary in the middle of a slot (17:30 with 60-minute slots), once', () => {
    const schedule: CourtScheduleInput = {
      operatingHours: [{ dayOfWeek: 1, openMinute: h(6), closeMinute: h(22) }],
      pricingRules: [
        { dayOfWeek: 1, startMinute: h(6), endMinute: h(17) + 30, pricePaisa: 120000 },
        { dayOfWeek: 1, startMinute: h(17) + 30, endMinute: h(21), pricePaisa: 160000 },
        { dayOfWeek: 1, startMinute: h(21), endMinute: h(22), pricePaisa: 120000 },
      ],
    };
    // 17:30 is the end of one price and the start of the next: reported once, not twice.
    expect(validateCourtSchedule(schedule, SLOT)).toEqual([
      'Monday: price boundary 17:30 is not at the start of a 60-minute slot',
    ]);
  });

  it('rejects a day that is not a whole number of slots (closing at 21:30)', () => {
    const schedule: CourtScheduleInput = {
      operatingHours: [{ dayOfWeek: 1, openMinute: h(6), closeMinute: h(21) + 30 }],
      pricingRules: [
        { dayOfWeek: 1, startMinute: h(6), endMinute: h(21) + 30, pricePaisa: 120000 },
      ],
    };
    expect(validateCourtSchedule(schedule, SLOT)).toEqual([
      'Monday: 06:00–21:30 is not a whole number of 60-minute slots',
    ]);
  });

  it('checks the grid of the court: the seed week does not fit 90-minute slots', () => {
    const errors = validateCourtSchedule(seedLikeSchedule(), 90);
    // 06:00–22:00 is 16 hours (not a multiple of 90 min); 17:00 is 11 hours after opening (not
    // either). 21:00 is 15 hours after opening = 10 slots, so it's fine.
    expect(errors).toContain('Sunday: 06:00–22:00 is not a whole number of 90-minute slots');
    expect(errors).toContain(
      'Sunday: price boundary 17:00 is not at the start of a 90-minute slot',
    );
    expect(errors).toHaveLength(14); // the same two problems on each of the 7 days
  });

  it('accepts a week that fits 90-minute slots', () => {
    const schedule: CourtScheduleInput = {
      operatingHours: [{ dayOfWeek: 5, openMinute: h(6), closeMinute: h(21) }],
      pricingRules: [
        { dayOfWeek: 5, startMinute: h(6), endMinute: h(7) + 30, pricePaisa: 100000 },
        { dayOfWeek: 5, startMinute: h(7) + 30, endMinute: h(18), pricePaisa: 120000 },
        { dayOfWeek: 5, startMinute: h(18), endMinute: h(21), pricePaisa: 180000 },
      ],
    };
    expect(validateCourtSchedule(schedule, 90)).toEqual([]);
  });

  it("anchors the grid at each day's own opening time", () => {
    // One "every day" price boundary at 17:00: on the 6:00 grid on Monday, but NOT on Saturday,
    // which opens at 06:30 (17:00 is 10.5 slots after 06:30).
    const schedule: CourtScheduleInput = {
      operatingHours: [
        { dayOfWeek: 1, openMinute: h(6), closeMinute: h(22) },
        { dayOfWeek: 6, openMinute: h(6) + 30, closeMinute: h(21) + 30 },
      ],
      pricingRules: [
        { dayOfWeek: null, startMinute: h(6), endMinute: h(17), pricePaisa: 120000 },
        { dayOfWeek: null, startMinute: h(17), endMinute: h(22), pricePaisa: 160000 },
      ],
    };
    const errors = validateCourtSchedule(schedule, SLOT);
    expect(errors).toContain(
      'Saturday: price boundary 17:00 is not at the start of a 60-minute slot',
    );
    expect(errors.some((error) => error.startsWith('Monday'))).toBe(false);
  });
});
