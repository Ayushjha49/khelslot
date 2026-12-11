import { setUserActive } from '../../api/admin-api';
import { getApiErrorMessage } from '../../api/api-client';
import type { AdminUser } from '../../api/api-types';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { ErrorMessage } from '../../components/ErrorMessage';
import { BADGE_CLASS } from '../../components/ui-classes';
import { useAdminAction } from '../../hooks/useAdminAction';
import { formatKathmanduDay } from '../../lib/kathmandu-date';

const ROLE_LABELS = { PLAYER: 'Player', OWNER: 'Owner', ADMIN: 'Admin' } as const;

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`;

/** One account: who, what they have done on the platform, and the on/off switch. */
export function AdminUserRow({ user }: { user: AdminUser }) {
  const toggle = useAdminAction((isActive: boolean) => setUserActive(user.id, isActive));
  const isDeactivated = user.deactivatedAt !== null;

  function handleToggle() {
    if (isDeactivated) {
      toggle.mutate(true);
      return;
    }
    const question =
      `Deactivate ${user.name}? They are logged out and can't log in again until reactivated. ` +
      'Their bookings and venues stay as they are.';
    if (window.confirm(question)) toggle.mutate(false);
  }

  return (
    <li>
      <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold text-ink">{user.name}</p>
            <span className={`${BADGE_CLASS} bg-booked text-ink`}>{ROLE_LABELS[user.role]}</span>
            {isDeactivated && (
              <span className={`${BADGE_CLASS} bg-danger-soft text-danger`}>Deactivated</span>
            )}
          </div>
          <p className="text-sm wrap-anywhere text-muted">
            {user.email} · {user.phone} · joined {formatKathmanduDay(user.createdAt)}
          </p>
          <p className="text-xs text-muted">
            {user.role === 'OWNER'
              ? plural(user._count.venues, 'venue')
              : plural(user._count.bookings, 'booking')}
            {user.deactivatedAt && ` · deactivated ${formatKathmanduDay(user.deactivatedAt)}`}
          </p>
          {toggle.error && <ErrorMessage message={getApiErrorMessage(toggle.error)} />}
        </div>
        {/* Admin accounts can't be switched off from here (the API refuses it too). */}
        {user.role !== 'ADMIN' && (
          <Button
            variant={isDeactivated ? 'outline' : 'danger'}
            className="self-start sm:self-auto"
            onClick={handleToggle}
            disabled={toggle.isPending}
          >
            {isDeactivated ? 'Reactivate' : 'Deactivate'}
          </Button>
        )}
      </Card>
    </li>
  );
}
