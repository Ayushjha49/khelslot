import type { BookingStatus } from '../../api/api-types';
import { SLOT_STATUS_STYLES } from '../slots/slot-status-styles';
import type { CalendarCell } from './calendar-cells';

// Look per booking status on the owner's calendar. On-hold reuses the players' slot style, so a
// hold looks the same to everyone.
const BOOKING_CELL_CLASSES: Record<BookingStatus, string> = {
  PENDING: SLOT_STATUS_STYLES.HELD.className,
  CONFIRMED: 'border-accent-ink/30 bg-accent-soft text-ink',
  COMPLETED: 'border-border bg-booked text-ink',
  NO_SHOW: 'border-danger/30 bg-danger-soft text-danger',
  CANCELLED: 'border-border bg-booked text-muted', // never on the calendar; here for completeness
  EXPIRED: 'border-border bg-booked text-muted',
};

export function getCellClass(cell: CalendarCell): string {
  if (cell.kind === 'booking') return BOOKING_CELL_CLASSES[cell.booking.status];
  if (cell.kind === 'block') return 'border-dashed border-border bg-booked text-muted';
  return cell.slot.status === 'PAST'
    ? 'border-border bg-bg text-muted'
    : 'border-border bg-surface text-ink hover:border-accent-ink';
}
