import type { BookingStatus } from '../../api/api-types';

const STATUS_BADGES: Record<BookingStatus, { label: string; className: string }> = {
  PENDING: { label: 'On hold, awaiting payment', className: 'bg-warning-soft text-warning-ink' },
  CONFIRMED: { label: 'Confirmed', className: 'bg-accent-soft text-accent-ink' },
  COMPLETED: { label: 'Played', className: 'bg-booked text-ink' },
  NO_SHOW: { label: 'No-show', className: 'bg-danger-soft text-danger' },
  CANCELLED: { label: 'Cancelled', className: 'bg-danger-soft text-danger' },
  EXPIRED: { label: 'Hold expired', className: 'bg-booked text-muted' },
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  const badge = STATUS_BADGES[status];
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${badge.className}`}>
      {badge.label}
    </span>
  );
}
