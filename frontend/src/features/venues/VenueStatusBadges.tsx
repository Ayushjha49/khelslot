import type { VenueStatus } from '../../api/api-types';

const STATUS_BADGES: Record<VenueStatus, { label: string; className: string }> = {
  PENDING_APPROVAL: { label: 'Pending approval', className: 'bg-amber-100 text-amber-800' },
  APPROVED: { label: 'Approved', className: 'bg-emerald-100 text-emerald-800' },
  REJECTED: { label: 'Rejected', className: 'bg-red-100 text-red-800' },
};

const badgeClass = 'rounded-full px-2 py-0.5 text-xs font-medium';

/**
 * Approval (set by an admin) and active (set by the owner) are separate, so both are shown:
 * an approved venue can be switched off, and a pending one can be inactive too.
 */
export function VenueStatusBadges({
  status,
  isActive,
}: {
  status: VenueStatus;
  isActive: boolean;
}) {
  const badge = STATUS_BADGES[status];
  return (
    <span className="flex flex-wrap gap-1">
      <span className={`${badgeClass} ${badge.className}`}>{badge.label}</span>
      {!isActive && <span className={`${badgeClass} bg-slate-200 text-slate-700`}>Inactive</span>}
    </span>
  );
}
