import type { SlotStatus } from '../../api/api-types';

/**
 * Look and label per status: the single source for the slot tiles and the legend.
 * "Selected" isn't a status (it's the player's pick); SlotGrid applies SELECTED_SLOT_CLASS over it.
 * On hold: dashed amber border plus a warning-soft tint so it stands out from Available at a glance;
 * the label stays ink (amber is too faint for text).
 */
export const SLOT_STATUS_STYLES: Record<
  SlotStatus,
  { label: string; className: string; isPriceStruck: boolean }
> = {
  AVAILABLE: {
    label: 'Available',
    className: 'border-border bg-surface text-ink',
    isPriceStruck: false,
  },
  HELD: {
    label: 'On hold',
    className: 'border-dashed border-held bg-warning-soft text-ink',
    isPriceStruck: false,
  },
  BOOKED: {
    label: 'Booked',
    className: 'border-border bg-booked text-booked-ink',
    isPriceStruck: true,
  },
  BLOCKED: {
    label: 'Unavailable',
    className: 'border-border bg-booked text-muted',
    isPriceStruck: false,
  },
  PAST: {
    label: 'Past',
    className: 'border-border bg-booked text-muted',
    isPriceStruck: false,
  },
};

/** The player's chosen slot: lime fill, dark text. */
export const SELECTED_SLOT_CLASS = 'border-accent bg-accent text-on-accent';

// The order the legend lists them in.
export const SLOT_STATUS_ORDER: SlotStatus[] = ['AVAILABLE', 'HELD', 'BOOKED', 'BLOCKED', 'PAST'];
