import { SELECTED_SLOT_CLASS, SLOT_STATUS_ORDER, SLOT_STATUS_STYLES } from './slot-status-styles';

const SWATCH_CLASS = 'inline-block h-3.5 w-3.5 rounded border-2';

/** The tile colours explained, drawn from the same styles as the tiles themselves. */
export function SlotLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Legend">
      {SLOT_STATUS_ORDER.map((status) => (
        <li key={status} className="flex items-center gap-1.5">
          <span
            className={`${SWATCH_CLASS} ${SLOT_STATUS_STYLES[status].className}`}
            aria-hidden="true"
          />
          {SLOT_STATUS_STYLES[status].label}
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <span className={`${SWATCH_CLASS} ${SELECTED_SLOT_CLASS}`} aria-hidden="true" />
        Selected
      </li>
    </ul>
  );
}
