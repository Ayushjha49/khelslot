import { describe, expect, it } from 'vitest';

import { kathmanduDateTimeToUtc } from '../../lib/time.js';
import { generateSlots, intervalsOverlap, type SlotGenerationInput } from './slot-generation.js';

// 2026-12-14 is a Monday (dayOfWeek 1); 2026-12-13 is a Sunday (dayOfWeek 0).
const MONDAY = '2026-12-14';
const SUNDAY = '2026-12-13';

/** Kathmandu wall-clock "HH:MM" on MONDAY → UTC instant, so tests read like a venue's schedule. */
function at(time: string, date = MONDAY): Date {
  const [hours, minutes] = time.split(':').map(Number);
  return kathmanduDateTimeToUtc(date, hours! * 60 + minutes!);
}

const NORMAL_PAISA = 120000;
const PEAK_PAISA = 160000;

/**
 * A court open 06:00–22:00 on Monday only (closed Sunday), Rs. 1200 normally and Rs. 1600 in the
 * 17:00–21:00 peak, 60-minute slots, nothing booked, and "now" the evening before.
 */
function input(overrides: Partial<SlotGenerationInput> = {}): SlotGenerationInput {
  return {
    date: MONDAY,
    slotDurationMinutes: 60,
    operatingHours: [{ dayOfWeek: 1, openMinute: 6 * 60, closeMinute: 22 * 60 }],
    pricingRules: [
      { dayOfWeek: null, startMinute: 6 * 60, endMinute: 17 * 60, pricePaisa: NORMAL_PAISA },
      { dayOfWeek: null, startMinute: 17 * 60, endMinute: 21 * 60, pricePaisa: PEAK_PAISA },
      { dayOfWeek: null, startMinute: 21 * 60, endMinute: 22 * 60, pricePaisa: NORMAL_PAISA },
    ],
    bookings: [],
    blocks: [],
    now: at('20:00', SUNDAY),
    ...overrides,
  };
}

function slotAt(slots: ReturnType<typeof generateSlots>, time: string) {
  const slot = slots.find((candidate) => candidate.startsAt.getTime() === at(time).getTime());
  if (!slot) throw new Error(`no slot at ${time}`);
  return slot;
}

describe('intervalsOverlap', () => {
  const interval = (start: string, end: string) => ({ startsAt: at(start), endsAt: at(end) });

  it('is true when the intervals share any time', () => {
    expect(intervalsOverlap(interval('17:00', '18:00'), interval('17:30', '18:30'))).toBe(true);
    expect(intervalsOverlap(interval('17:00', '20:00'), interval('18:00', '19:00'))).toBe(true);
    expect(intervalsOverlap(interval('18:00', '19:00'), interval('17:00', '20:00'))).toBe(true);
  });

  it('is false when they only touch or are apart', () => {
    expect(intervalsOverlap(interval('17:00', '18:00'), interval('18:00', '19:00'))).toBe(false);
    expect(intervalsOverlap(interval('18:00', '19:00'), interval('17:00', '18:00'))).toBe(false);
    expect(intervalsOverlap(interval('06:00', '07:00'), interval('20:00', '21:00'))).toBe(false);
  });
});

describe('generateSlots: the grid', () => {
  it('cuts opening hours into back-to-back slots, converted to UTC', () => {
    const slots = generateSlots(input());

    expect(slots).toHaveLength(16); // 06:00 … 21:00 starts
    // 06:00 in Kathmandu (UTC+05:45) is 00:15 UTC the same day.
    expect(slots[0]!.startsAt.toISOString()).toBe('2026-12-14T00:15:00.000Z');
    expect(slots[0]!.endsAt.toISOString()).toBe('2026-12-14T01:15:00.000Z');
    expect(slots.at(-1)!.endsAt.getTime()).toBe(at('22:00').getTime());
    expect(slots.every((slot) => slot.status === 'AVAILABLE')).toBe(true);
  });

  it('uses the court slot length', () => {
    const slots = generateSlots(input({ slotDurationMinutes: 90, pricingRules: [] }));
    expect(slots).toEqual([]); // no prices at all → nothing bookable (see next test for the rule)

    const priced = generateSlots(
      input({
        slotDurationMinutes: 90,
        operatingHours: [{ dayOfWeek: 1, openMinute: 6 * 60, closeMinute: 9 * 60 }],
        pricingRules: [
          { dayOfWeek: null, startMinute: 6 * 60, endMinute: 9 * 60, pricePaisa: NORMAL_PAISA },
        ],
      }),
    );
    expect(priced.map((slot) => slot.startsAt)).toEqual([at('06:00'), at('07:30')]);
  });

  it('returns no slots on a closed day', () => {
    expect(generateSlots(input({ date: SUNDAY }))).toEqual([]);
  });

  it('handles a court that closes at midnight (24:00)', () => {
    const slots = generateSlots(
      input({
        operatingHours: [{ dayOfWeek: 1, openMinute: 22 * 60, closeMinute: 24 * 60 }],
        pricingRules: [
          { dayOfWeek: null, startMinute: 22 * 60, endMinute: 24 * 60, pricePaisa: NORMAL_PAISA },
        ],
      }),
    );
    expect(slots).toHaveLength(2);
    // The last slot ends at Tuesday 00:00 Kathmandu time.
    expect(slots[1]!.endsAt.getTime()).toBe(at('00:00', '2026-12-15').getTime());
  });
});

describe('generateSlots: pricing', () => {
  it('charges the peak price from 17:00 to 21:00 and the normal price around it', () => {
    const slots = generateSlots(input());

    expect(slotAt(slots, '16:00').pricePaisa).toBe(NORMAL_PAISA);
    expect(slotAt(slots, '17:00').pricePaisa).toBe(PEAK_PAISA);
    expect(slotAt(slots, '20:00').pricePaisa).toBe(PEAK_PAISA);
    expect(slotAt(slots, '21:00').pricePaisa).toBe(NORMAL_PAISA);
  });

  it('uses a weekday-only price on that weekday', () => {
    const slots = generateSlots(
      input({
        pricingRules: [
          { dayOfWeek: 1, startMinute: 6 * 60, endMinute: 22 * 60, pricePaisa: 180000 },
          // A rule for another weekday must be ignored on Monday.
          { dayOfWeek: 2, startMinute: 6 * 60, endMinute: 22 * 60, pricePaisa: 999900 },
        ],
      }),
    );
    expect(slots.every((slot) => slot.pricePaisa === 180000)).toBe(true);
  });

  it('leaves out a slot that has no price, instead of offering it for free', () => {
    const slots = generateSlots(
      input({
        pricingRules: [
          { dayOfWeek: null, startMinute: 6 * 60, endMinute: 21 * 60, pricePaisa: NORMAL_PAISA },
        ],
      }),
    );
    expect(slots).toHaveLength(15);
    expect(slots.some((slot) => slot.startsAt.getTime() === at('21:00').getTime())).toBe(false);
  });
});

describe('generateSlots: status', () => {
  it('marks slots that have already started today as PAST', () => {
    const slots = generateSlots(input({ now: at('10:30') }));

    expect(slotAt(slots, '09:00').status).toBe('PAST');
    expect(slotAt(slots, '10:00').status).toBe('PAST'); // started 30 minutes ago
    expect(slotAt(slots, '11:00').status).toBe('AVAILABLE');
  });

  it('marks a confirmed booking as BOOKED', () => {
    const slots = generateSlots(
      input({
        bookings: [
          { startsAt: at('18:00'), endsAt: at('19:00'), status: 'CONFIRMED', holdExpiresAt: null },
        ],
      }),
    );
    expect(slotAt(slots, '17:00').status).toBe('AVAILABLE');
    expect(slotAt(slots, '18:00').status).toBe('BOOKED');
    expect(slotAt(slots, '19:00').status).toBe('AVAILABLE'); // touching ends don't overlap
  });

  it('marks a pending booking whose hold is still running as HELD', () => {
    const now = at('20:00', SUNDAY);
    const slots = generateSlots(
      input({
        now,
        bookings: [
          {
            startsAt: at('18:00'),
            endsAt: at('19:00'),
            status: 'PENDING',
            holdExpiresAt: new Date(now.getTime() + 5 * 60_000),
          },
        ],
      }),
    );
    expect(slotAt(slots, '18:00').status).toBe('HELD');
  });

  it('treats an expired hold as AVAILABLE, even before the cron job has marked it EXPIRED', () => {
    const now = at('20:00', SUNDAY);
    const slots = generateSlots(
      input({
        now,
        bookings: [
          {
            startsAt: at('18:00'),
            endsAt: at('19:00'),
            status: 'PENDING',
            holdExpiresAt: new Date(now.getTime() - 60_000),
          },
        ],
      }),
    );
    expect(slotAt(slots, '18:00').status).toBe('AVAILABLE');
  });

  it('ignores cancelled and expired bookings', () => {
    const slots = generateSlots(
      input({
        bookings: [
          { startsAt: at('18:00'), endsAt: at('19:00'), status: 'CANCELLED', holdExpiresAt: null },
          { startsAt: at('19:00'), endsAt: at('20:00'), status: 'EXPIRED', holdExpiresAt: null },
        ],
      }),
    );
    expect(slotAt(slots, '18:00').status).toBe('AVAILABLE');
    expect(slotAt(slots, '19:00').status).toBe('AVAILABLE');
  });

  it('marks every slot a block touches as BLOCKED, even partly', () => {
    const slots = generateSlots(
      input({ blocks: [{ startsAt: at('09:30'), endsAt: at('11:00') }] }),
    );
    expect(slotAt(slots, '08:00').status).toBe('AVAILABLE');
    expect(slotAt(slots, '09:00').status).toBe('BLOCKED'); // 09:30–10:00 is inside the block
    expect(slotAt(slots, '10:00').status).toBe('BLOCKED');
    expect(slotAt(slots, '11:00').status).toBe('AVAILABLE');
  });

  it('marks a slot BOOKED when a booking only partly overlaps it', () => {
    // E.g. a 90-minute booking made before the owner switched to 60-minute slots.
    const slots = generateSlots(
      input({
        bookings: [
          { startsAt: at('18:30'), endsAt: at('20:00'), status: 'CONFIRMED', holdExpiresAt: null },
        ],
      }),
    );
    expect(slotAt(slots, '18:00').status).toBe('BOOKED');
    expect(slotAt(slots, '19:00').status).toBe('BOOKED');
  });

  it('applies the precedence PAST > BOOKED > HELD > BLOCKED', () => {
    const now = at('12:30');
    const hold = { status: 'PENDING' as const, holdExpiresAt: new Date(now.getTime() + 60_000) };
    const slots = generateSlots(
      input({
        now,
        bookings: [
          { startsAt: at('12:00'), endsAt: at('13:00'), status: 'CONFIRMED', holdExpiresAt: null },
          { startsAt: at('14:00'), endsAt: at('15:00'), status: 'CONFIRMED', holdExpiresAt: null },
          { startsAt: at('15:00'), endsAt: at('16:00'), ...hold },
        ],
        blocks: [{ startsAt: at('12:00'), endsAt: at('17:00') }],
      }),
    );
    expect(slotAt(slots, '12:00').status).toBe('PAST');
    expect(slotAt(slots, '13:00').status).toBe('BLOCKED');
    expect(slotAt(slots, '14:00').status).toBe('BOOKED');
    expect(slotAt(slots, '15:00').status).toBe('HELD');
    expect(slotAt(slots, '16:00').status).toBe('BLOCKED');
  });
});
