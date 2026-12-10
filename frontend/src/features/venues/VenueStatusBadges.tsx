import type { VenueStatus } from '../../api/api-types';

const STATUS_BADGES: Record<VenueStatus, { label: string; className: string }> = {
  PENDING_APPROVAL: { label: 'Pending approval', className: 'bg-warning-soft text-warning-ink' },
  APPROVED: { label: 'Approved', className: 'bg-accent-soft text-accent-ink' },
  REJECTED: { label: 'Rejected', className: 'bg-danger-soft text-danger' },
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
      {!isActive && <span className={`${badgeClass} bg-booked text-ink`}>Inactive</span>}
    </span>
  );
}
