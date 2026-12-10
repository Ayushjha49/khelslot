import type { BookingStatus } from '../../generated/prisma/client.js';
import { getDayOfWeek, kathmanduDateTimeToUtc } from '../../lib/time.js';

/**
 * The slot engine. Pure: no DB and no clock (`now` is a parameter), so every case is unit-tested
 * with fixed inputs. slots.service.ts loads the data and calls this.
 *
 * Slots are computed, never stored: the court's hours and prices define the grid, and bookings
 * and blocks are laid on top of it. Changing the schedule changes future slots instantly, with no
 * rows to migrate.
 */

export const SLOT_STATUSES = ['AVAILABLE', 'BOOKED', 'HELD', 'BLOCKED', 'PAST'] as const;
export type SlotStatus = (typeof SLOT_STATUSES)[number];

export type Slot = {
  startsAt: Date;
  endsAt: Date;
  pricePaisa: number;
  status: SlotStatus;
};

type Interval = { startsAt: Date; endsAt: Date };

export type SlotGenerationInput = {
  /** Kathmandu calendar date, "YYYY-MM-DD". */
  date: string;
  slotDurationMinutes: number;
  /** All of the court's rows; the ones for other weekdays are ignored. */
  operatingHours: { dayOfWeek: number; openMinute: number; closeMinute: number }[];
  pricingRules: {
    dayOfWeek: number | null;
    startMinute: number;
    endMinute: number;
    pricePaisa: number;
  }[];
  /** Bookings that may overlap the day. Cancelled/expired ones may be passed; they're ignored. */
  bookings: (Interval & { status: BookingStatus; holdExpiresAt: Date | null })[];
  blocks: Interval[];
  now: Date;
};

/**
 * Two half-open intervals [start, end) overlap if each one starts before the other ends.
 *
 *   a:      |-------|                 a starts before b ends   ✓
 *   b:          |-------|             b starts before a ends   ✓   → overlap
 *
 *   a:  |-------|                     a starts before b ends   ✓
 *   b:          |-------|             b starts before a ends   ✗ (equal) → no overlap
 *
 * Half-open means a 17:00–18:00 slot and an 18:00–19:00 booking only touch, they don't clash.
 */
export function intervalsOverlap(a: Interval, b: Interval): boolean {
  return a.startsAt < b.endsAt && b.startsAt < a.endsAt;
}

export function generateSlots(input: SlotGenerationInput): Slot[] {
  const dayOfWeek = getDayOfWeek(input.date);
  const hours = input.operatingHours.find((row) => row.dayOfWeek === dayOfWeek);
  if (!hours) return []; // no row for this weekday = closed

  const rulesForDay = input.pricingRules.filter(
    (rule) => rule.dayOfWeek === null || rule.dayOfWeek === dayOfWeek,
  );

  const slots: Slot[] = [];
  // The grid starts at opening time; Stage 3's schedule validation guarantees the day is a whole
  // number of slots and every price boundary falls on a slot start.
  for (
    let startMinute = hours.openMinute;
    startMinute + input.slotDurationMinutes <= hours.closeMinute;
    startMinute += input.slotDurationMinutes
  ) {
    // The rule that contains the slot's start. Validated schedules have exactly one.
    const rule = rulesForDay.find(
      (candidate) => candidate.startMinute <= startMinute && startMinute < candidate.endMinute,
    );
    // An unpriced slot can only come from data that skipped validation. Leaving it out is safer
    // than showing it at Rs. 0 or failing the whole day.
    if (!rule) continue;

    const slot = {
      startsAt: kathmanduDateTimeToUtc(input.date, startMinute),
      endsAt: kathmanduDateTimeToUtc(input.date, startMinute + input.slotDurationMinutes),
    };
    slots.push({ ...slot, pricePaisa: rule.pricePaisa, status: getSlotStatus(slot, input) });
  }
  return slots;
}

/**
 * Most important fact first: PAST > BOOKED > HELD > BLOCKED > AVAILABLE.
 * To a player anything but AVAILABLE means "can't book"; the order matters for what is shown
 * (and later for the owner's calendar, where a real booking beats a block it overlaps).
 */
function getSlotStatus(slot: Interval, input: SlotGenerationInput): SlotStatus {
  // A slot that has started can't be booked any more, even if nobody took it.
  if (slot.startsAt <= input.now) return 'PAST';

  const overlapping = input.bookings.filter((booking) => intervalsOverlap(slot, booking));
  if (overlapping.some((booking) => isBookedStatus(booking.status))) return 'BOOKED';
  if (overlapping.some((booking) => isActiveHold(booking, input.now))) return 'HELD';
  if (input.blocks.some((block) => intervalsOverlap(slot, block))) return 'BLOCKED';
  return 'AVAILABLE';
}

function isBookedStatus(status: BookingStatus): boolean {
  return status === 'CONFIRMED' || status === 'COMPLETED' || status === 'NO_SHOW';
}

/**
 * A hold counts only while it runs. The cron job that flips expired holds to EXPIRED runs once a
 * minute (jobs/expire-holds.job.ts), so in between a PENDING row can already be past its expiry: checking the time
 * here frees the slot at the exact second, without waiting for the job.
 */
function isActiveHold(
  booking: { status: BookingStatus; holdExpiresAt: Date | null },
  now: Date,
): boolean {
  if (booking.status !== 'PENDING') return false;
  // A pending booking without an expiry shouldn't exist; treat it as held rather than double-book.
  return booking.holdExpiresAt === null || booking.holdExpiresAt > now;
}
