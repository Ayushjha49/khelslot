import { formatMinuteOfDay } from '../../lib/time.js';
import type { CourtScheduleInput } from './courts.schema.js';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

type PricingRule = CourtScheduleInput['pricingRules'][number];

/**
 * Checks the rules that compare rows with each other. Pure: no DB, no clock, so it's unit-tested
 * directly. Zod has already checked each row on its own (times on the grid, start < end).
 *
 * Returns all the problems it finds (an empty array = valid), so the owner can fix most of them in
 * one go. (A price outside opening hours can hide a gap next to it until it's fixed.)
 *
 * The goal: on every open day, each open minute has EXACTLY ONE price. Not zero (the slot engine
 * would have a slot with no price), not two (which price wins?).
 */
export function validateCourtSchedule(
  schedule: CourtScheduleInput,
  slotDurationMinutes: number,
): string[] {
  const errors: string[] = [];
  const openDays = new Map<number, { openMinute: number; closeMinute: number }>();

  for (const hours of schedule.operatingHours) {
    const day = DAY_NAMES[hours.dayOfWeek];
    if (openDays.has(hours.dayOfWeek)) {
      errors.push(`${day}: opening hours are given twice`);
      continue;
    }
    openDays.set(hours.dayOfWeek, hours);
  }

  // A day-specific price on a day the court is closed is almost certainly a mistake.
  for (const rule of schedule.pricingRules) {
    if (rule.dayOfWeek !== null && !openDays.has(rule.dayOfWeek)) {
      errors.push(`${DAY_NAMES[rule.dayOfWeek]}: has a price but the court is closed that day`);
    }
  }

  for (const [dayOfWeek, hours] of openDays) {
    const rulesForDay = schedule.pricingRules.filter(
      (rule) => rule.dayOfWeek === null || rule.dayOfWeek === dayOfWeek,
    );
    errors.push(...checkDayIsPricedExactlyOnce(DAY_NAMES[dayOfWeek]!, hours, rulesForDay));
    errors.push(
      ...checkDayFitsSlotGrid(DAY_NAMES[dayOfWeek]!, hours, rulesForDay, slotDurationMinutes),
    );
  }

  return errors;
}

/**
 * The slot grid: slots start at opening time and follow each other every `slotDurationMinutes`.
 * Every open day must be a whole number of slots, and every price must start and end on a slot
 * start, so each slot has exactly one price (the slot engine never has to split a slot between two prices).
 *
 *   60-minute slots, open 06:00:   06:00  07:00  08:00 … 17:00  18:00 …   ← allowed boundaries
 *   a price ending at 17:30        → the 17:00–18:00 slot would be half normal, half peak
 */
function checkDayFitsSlotGrid(
  day: string,
  hours: { openMinute: number; closeMinute: number },
  rules: PricingRule[],
  slotDurationMinutes: number,
): string[] {
  const errors: string[] = [];
  const time = formatMinuteOfDay;

  // Rule 1: the day must be a whole number of slots.
  if ((hours.closeMinute - hours.openMinute) % slotDurationMinutes !== 0) {
    errors.push(
      `${day}: ${time(hours.openMinute)}–${time(hours.closeMinute)} ` +
        `is not a whole number of ${slotDurationMinutes}-minute slots`,
    );
  }

  // Rule 2: price boundaries inside the day must be on a slot start.
  // A Set keeps each boundary once (17:30 is often the end of one price AND the start of the next).
  const boundaries = new Set<number>();
  for (const rule of rules) {
    for (const minute of [rule.startMinute, rule.endMinute]) {
      if (minute > hours.openMinute && minute < hours.closeMinute) {
        boundaries.add(minute);
      }
    }
  }

  for (const minute of [...boundaries].sort((a, b) => a - b)) {
    if ((minute - hours.openMinute) % slotDurationMinutes !== 0) {
      errors.push(
        `${day}: price boundary ${time(minute)} is not at the start of a ` +
          `${slotDurationMinutes}-minute slot`,
      );
    }
  }

  return errors;
}

/**
 * One sweep from opening to closing time over the day's rules, sorted by start.
 * `pricedUntil` = how far the day is already priced. For each rule:
 *   starts AFTER pricedUntil  → the minutes in between have no price (gap)
 *   starts BEFORE pricedUntil → it overlaps something already priced (or starts before opening)
 * Then whatever is left after the last rule is a gap, and a rule past closing time is outside hours.
 *
 *   open 06:00                                            close 22:00
 *   |---- 06:00–17:00 normal ----|--- 17:00–21:00 peak ---|-- 21:00–22:00 --|   ✓ exactly once
 */
function checkDayIsPricedExactlyOnce(
  day: string,
  hours: { openMinute: number; closeMinute: number },
  rules: PricingRule[],
): string[] {
  const errors: string[] = [];
  const time = formatMinuteOfDay;
  const sortedRules = [...rules].sort((a, b) => a.startMinute - b.startMinute);
  let pricedUntil = hours.openMinute;

  for (const rule of sortedRules) {
    const range = `${time(rule.startMinute)}–${time(rule.endMinute)}`;

    if (rule.startMinute < hours.openMinute || rule.endMinute > hours.closeMinute) {
      errors.push(
        `${day}: price ${range} is outside opening hours ` +
          `${time(hours.openMinute)}–${time(hours.closeMinute)}`,
      );
    } else if (rule.startMinute < pricedUntil) {
      errors.push(`${day}: price ${range} overlaps another price before ${time(pricedUntil)}`);
    } else if (rule.startMinute > pricedUntil) {
      errors.push(`${day}: no price for ${time(pricedUntil)}–${time(rule.startMinute)}`);
    }
    pricedUntil = Math.max(pricedUntil, rule.endMinute);
  }

  if (pricedUntil < hours.closeMinute) {
    errors.push(`${day}: no price for ${time(pricedUntil)}–${time(hours.closeMinute)}`);
  }
  return errors;
}
