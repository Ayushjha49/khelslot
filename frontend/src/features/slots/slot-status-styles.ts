import type { SlotStatus } from '../../api/api-types';

/** Colour and label per status. Only AVAILABLE looks "live"; everything else is muted. */
export const SLOT_STATUS_STYLES: Record<SlotStatus, { label: string; className: string }> = {
  AVAILABLE: {
    label: 'Available',
    className: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  },
  HELD: {
    label: 'On hold',
    className: 'border-amber-300 bg-amber-50 text-amber-900',
  },
  BOOKED: {
    label: 'Booked',
    className: 'border-slate-300 bg-slate-200 text-slate-600',
  },
  BLOCKED: {
    label: 'Unavailable',
    className: 'border-slate-200 bg-slate-100 text-slate-500',
  },
  PAST: {
    label: 'Past',
    className: 'border-slate-200 bg-white text-slate-400',
  },
};

// The order the legend lists them in.
export const SLOT_STATUS_ORDER: SlotStatus[] = ['AVAILABLE', 'HELD', 'BOOKED', 'BLOCKED', 'PAST'];
