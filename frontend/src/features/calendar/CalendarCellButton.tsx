import { formatKathmanduTime } from '../../lib/kathmandu-date';
import { formatRupees } from '../../lib/money';
import type { CalendarCell } from './calendar-cells';
import { getCellClass } from './calendar-cell-styles';

type CalendarCellButtonProps = {
  cell: CalendarCell;
  isSelected: boolean;
  onSelect: () => void;
};

/** One slot on the owner's calendar: its time and what's on it. Click → details and actions. */
export function CalendarCellButton({ cell, isSelected, onSelect }: CalendarCellButtonProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={isSelected}
      className={`flex w-full flex-col items-start rounded-xl border px-2.5 py-1.5 text-left text-xs transition-colors ${getCellClass(cell)} ${
        isSelected ? 'ring-2 ring-accent-ink ring-offset-1' : ''
      }`}
    >
      <span className="font-semibold">{formatKathmanduTime(cell.slot.startsAt)}</span>
      <span className="w-full truncate">
        <CellSummary cell={cell} />
      </span>
    </button>
  );
}

function CellSummary({ cell }: { cell: CalendarCell }) {
  if (cell.kind === 'booking') {
    const { booking } = cell;
    const name = booking.customer?.name ?? 'Player';
    if (booking.status === 'PENDING') return <>On hold · {name}</>;
    if (booking.status === 'NO_SHOW') return <>No-show · {name}</>;
    return (
      <>
        {booking.source === 'WALK_IN' && 'Walk-in · '}
        {name}
      </>
    );
  }
  if (cell.kind === 'block')
    return <>Blocked{cell.block.reason ? ` · ${cell.block.reason}` : ''}</>;
  if (cell.slot.status === 'PAST') return <span aria-label="Not booked">—</span>;
  return <>{formatRupees(cell.slot.pricePaisa)}</>;
}
