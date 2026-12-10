import type { BookingStatus } from '../../api/api-types';

const STATUS_BADGES: Record<BookingStatus, { label: string; className: string }> = {
  PENDING: { label: 'On hold, awaiting payment', className: 'bg-amber-100 text-amber-800' },
  CONFIRMED: { label: 'Confirmed', className: 'bg-emerald-100 text-emerald-800' },
  COMPLETED: { label: 'Played', className: 'bg-slate-200 text-slate-700' },
  CANCELLED: { label: 'Cancelled', className: 'bg-red-100 text-red-800' },
  EXPIRED: { label: 'Hold expired', className: 'bg-slate-200 text-slate-600' },
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  const badge = STATUS_BADGES[status];
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${badge.className}`}>
      {badge.label}
    </span>
  );
}
