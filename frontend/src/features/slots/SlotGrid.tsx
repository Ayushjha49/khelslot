import type { Slot } from '../../api/api-types';
import { formatKathmanduTime } from '../../lib/kathmandu-date';
import { formatRupees } from '../../lib/money';
import { SLOT_STATUS_STYLES } from './slot-status-styles';

type SlotGridProps = {
  slots: Slot[];
  /** startsAt of the picked slot, if any. */
  selectedStartsAt: string | null;
  onSlotSelect: (slot: Slot) => void;
};

/**
 * The day's slots as tiles: time, price and status. Available tiles are buttons; the rest are
 * plain text, so keyboard and screen-reader users only meet what they can actually pick.
 */
export function SlotGrid({ slots, selectedStartsAt, onSlotSelect }: SlotGridProps) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
      {slots.map((slot) => {
        const style = SLOT_STATUS_STYLES[slot.status];
        const isAvailable = slot.status === 'AVAILABLE';
        const isSelected = slot.startsAt === selectedStartsAt;
        const content = (
          <>
            <p className="font-semibold">
              {formatKathmanduTime(slot.startsAt)} – {formatKathmanduTime(slot.endsAt)}
            </p>
            <p className={isAvailable ? '' : 'line-through decoration-1'}>
              {formatRupees(slot.pricePaisa)}
            </p>
            <p className="text-xs">{isSelected ? 'Selected' : style.label}</p>
          </>
        );
        return (
          <li key={slot.startsAt}>
            {isAvailable ? (
              <button
                type="button"
                onClick={() => onSlotSelect(slot)}
                aria-pressed={isSelected}
                className={`w-full rounded-md border px-3 py-2 text-left text-sm focus:ring-2 focus:ring-emerald-600/40 focus:outline-none ${
                  isSelected
                    ? 'border-emerald-700 bg-emerald-600 text-white'
                    : `${style.className} hover:border-emerald-600`
                }`}
              >
                {content}
              </button>
            ) : (
              <div className={`rounded-md border px-3 py-2 text-sm ${style.className}`}>
                {content}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
