import type { CourtBlock, OwnerBooking, Slot } from '../../api/api-types';

/**
 * One cell of the owner's calendar: a slot of the grid, with whatever sits on it. A booking beats
 * a block (it's what the owner must act on), a block beats an empty slot.
 */
export type CalendarCell =
  | { kind: 'booking'; slot: Slot; booking: OwnerBooking }
  | { kind: 'block'; slot: Slot; block: CourtBlock }
  | { kind: 'empty'; slot: Slot };

type Interval = { startsAt: string; endsAt: string };

/** Same half-open overlap rule as the backend's slot engine. */
function overlaps(a: Interval, b: Interval): boolean {
  return (
    Date.parse(a.startsAt) < Date.parse(b.endsAt) && Date.parse(b.startsAt) < Date.parse(a.endsAt)
  );
}

/** Lays one court's bookings and blocks onto its slots for one day. */
export function toCalendarCells(
  slots: Slot[],
  bookings: OwnerBooking[],
  blocks: CourtBlock[],
): CalendarCell[] {
  return slots.map((slot) => {
    const booking = bookings.find((candidate) => overlaps(slot, candidate));
    if (booking) return { kind: 'booking', slot, booking };
    const block = blocks.find((candidate) => overlaps(slot, candidate));
    if (block) return { kind: 'block', slot, block };
    return { kind: 'empty', slot };
  });
}
