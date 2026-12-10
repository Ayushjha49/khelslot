import type { Slot } from '../../api/api-types';
import { formatKathmanduTime } from '../../lib/kathmandu-date';
import { formatRupees } from '../../lib/money';
import { SLOT_STATUS_STYLES } from './slot-status-styles';

/**
 * The day's slots as tiles: time, price and status. Read-only for now; picking a slot to book
 * comes with the booking flow (Stage 6).
 */
export function SlotGrid({ slots }: { slots: Slot[] }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
      {slots.map((slot) => {
        const style = SLOT_STATUS_STYLES[slot.status];
        const isAvailable = slot.status === 'AVAILABLE';
        return (
          <li
            key={slot.startsAt}
            className={`rounded-md border px-3 py-2 text-sm ${style.className}`}
          >
            <p className="font-semibold">
              {formatKathmanduTime(slot.startsAt)} – {formatKathmanduTime(slot.endsAt)}
            </p>
            <p className={isAvailable ? '' : 'line-through decoration-1'}>
              {formatRupees(slot.pricePaisa)}
            </p>
            <p className="text-xs">{style.label}</p>
          </li>
        );
      })}
    </ul>
  );
}
