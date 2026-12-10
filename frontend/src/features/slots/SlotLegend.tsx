import { SLOT_STATUS_ORDER, SLOT_STATUS_STYLES } from './slot-status-styles';

export function SlotLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600" aria-label="Legend">
      {SLOT_STATUS_ORDER.map((status) => (
        <li key={status} className="flex items-center gap-1.5">
          <span
            className={`inline-block h-3 w-3 rounded-sm border ${SLOT_STATUS_STYLES[status].className}`}
            aria-hidden="true"
          />
          {SLOT_STATUS_STYLES[status].label}
        </li>
      ))}
    </ul>
  );
}
