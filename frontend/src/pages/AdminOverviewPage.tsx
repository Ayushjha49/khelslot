import { Link } from 'react-router';

import { getApiErrorMessage } from '../api/api-client';
import { ErrorMessage } from '../components/ErrorMessage';
import { TEXT_LINK_CLASS } from '../components/ui-classes';
import { StatTile } from '../features/stats/StatTile';
import { useAdminStats } from '../hooks/useAdminStats';
import { formatRupees } from '../lib/money';

/** /admin: the platform in numbers, and the two queues that need someone (approvals, refunds). */
export function AdminOverviewPage() {
  const { data: stats, isPending, error } = useAdminStats();

  if (isPending) return <p className="text-muted">Loading stats…</p>;
  if (error) return <ErrorMessage message={getApiErrorMessage(error)} />;

  const { recent, allTime } = stats.revenuePaisa;
  const windowLabel = `last ${stats.windowDays} days`;

  return (
    <div className="space-y-8">
      <title>Admin · KhelSlot</title>

      <section className="grid gap-3 sm:grid-cols-2">
        <QueueCard
          to="/admin/venues?status=PENDING_APPROVAL"
          count={stats.venues.pendingApproval}
          label={
            stats.venues.pendingApproval === 1
              ? 'venue waiting for approval'
              : 'venues waiting for approval'
          }
        />
        <QueueCard
          to="/admin/refunds"
          count={stats.refundsOwed.count}
          label={`${stats.refundsOwed.count === 1 ? 'refund' : 'refunds'} owed (${formatRupees(stats.refundsOwed.amountPaisa)})`}
        />
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-ink">Bookings and revenue</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <StatTile
            label="Bookings"
            value={String(stats.bookings.recent)}
            detail={`${windowLabel} · ${stats.bookings.allTime} all time incl. upcoming`}
          />
          <StatTile
            label="Online revenue (Khalti)"
            value={formatRupees(recent.online)}
            detail={`${windowLabel} · ${formatRupees(allTime.online)} all time`}
          />
          <StatTile
            label="Walk-in revenue"
            value={formatRupees(recent.walkIn)}
            detail={`${windowLabel} · ${formatRupees(allTime.walkIn)} all time`}
          />
        </div>
        <p className="text-xs text-muted">
          By play date, Kathmandu time; "all time" also counts upcoming paid bookings. Counted like
          the owner dashboards: confirmed, played and no-show bookings; revenue excludes walk-ins
          who didn't show (they never paid).
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-ink">Platform</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <StatTile
            label="Venues live"
            value={String(stats.venues.approved)}
            detail={`${stats.venues.pendingApproval} pending · ${stats.venues.rejected} rejected`}
          />
          <StatTile
            label="Players"
            value={String(stats.users.players)}
            detail={`${stats.users.owners} owners · ${stats.users.deactivated} deactivated`}
          />
          <StatTile label="Reviews removed" value={String(stats.reviewsRemoved)} />
        </div>
      </section>
    </div>
  );
}

function QueueCard({ to, count, label }: { to: string; count: number; label: string }) {
  return (
    <Link
      to={to}
      className={`flex items-baseline gap-3 rounded-2xl border p-5 ${
        count > 0 ? 'border-held bg-warning-soft' : 'border-border bg-surface'
      }`}
    >
      <span className="font-display text-3xl font-bold text-ink">{count}</span>
      <span className="text-ink">{label}</span>
      <span className={`ml-auto text-sm ${TEXT_LINK_CLASS}`}>Open ›</span>
    </Link>
  );
}
