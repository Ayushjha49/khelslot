import type { Slot } from '../../api/api-types';
import { formatKathmanduTime } from '../../lib/kathmandu-date';
import { formatRupees } from '../../lib/money';
import { SELECTED_SLOT_CLASS, SLOT_STATUS_STYLES } from './slot-status-styles';

type SlotGridProps = {
  slots: Slot[];
  /** startsAt of the picked slot, if any. */
  selectedStartsAt: string | null;
  onSlotSelect: (slot: Slot) => void;
};

const TILE_CLASS =
  'flex min-h-[76px] w-full flex-col justify-center rounded-xl border px-3 py-2 text-left text-sm';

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
            <span className="font-semibold">
              {formatKathmanduTime(slot.startsAt)} – {formatKathmanduTime(slot.endsAt)}
            </span>
            <span className={style.isPriceStruck ? 'line-through decoration-1' : ''}>
              {formatRupees(slot.pricePaisa)}
            </span>
            <span className="text-xs font-medium">{isSelected ? 'Selected' : style.label}</span>
          </>
        );
        return (
          <li key={slot.startsAt}>
            {isAvailable ? (
              <button
                type="button"
                onClick={() => onSlotSelect(slot)}
                aria-pressed={isSelected}
                className={`${TILE_CLASS} transition-colors ${
                  isSelected ? SELECTED_SLOT_CLASS : `${style.className} hover:border-accent-ink`
                }`}
              >
                {content}
              </button>
            ) : (
              <div className={`${TILE_CLASS} ${style.className}`}>{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
