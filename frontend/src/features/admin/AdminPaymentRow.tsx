import { markPaymentRefunded } from '../../api/admin-api';
import { getApiErrorMessage } from '../../api/api-client';
import type { AdminPayment } from '../../api/api-types';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { ErrorMessage } from '../../components/ErrorMessage';
import { useAdminAction } from '../../hooks/useAdminAction';
import { formatKathmanduDay, formatKathmanduTimeRange } from '../../lib/kathmandu-date';
import { formatRupees } from '../../lib/money';
import { BookingStatusBadge } from '../bookings/BookingStatusBadge';

/**
 * One payment to refund. The refund itself happens in the Khalti merchant dashboard (find it by
 * the transaction id or pidx); "Mark refunded" only records that it's done.
 */
export function AdminPaymentRow({ payment }: { payment: AdminPayment }) {
  const markRefunded = useAdminAction(() => markPaymentRefunded(payment.id));
  const { booking } = payment;

  function handleMarkRefunded() {
    const question = `Have you refunded ${formatRupees(payment.amountPaisa)} in the Khalti merchant dashboard? This only records it.`;
    if (window.confirm(question)) markRefunded.mutate(undefined);
  }

  return (
    <li>
      <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-display text-lg font-bold text-ink">
              {formatRupees(payment.amountPaisa)}
            </p>
            <BookingStatusBadge status={booking.status} />
          </div>
          <p className="text-sm text-ink">
            {booking.user
              ? `${booking.user.name}, ${booking.user.email}, ${booking.user.phone}`
              : '—'}
          </p>
          <p className="text-sm text-muted">
            {booking.court.venue.name} · {booking.court.name} ·{' '}
            {formatKathmanduTimeRange(booking.startsAt, booking.endsAt)}
          </p>
          <p className="text-xs wrap-anywhere text-muted">
            Khalti transaction: {payment.transactionId ?? 'not recorded'} · pidx: {payment.pidx}
          </p>
          {payment.refundedAt && (
            <p className="text-xs text-muted">Refunded {formatKathmanduDay(payment.refundedAt)}</p>
          )}
          {markRefunded.error && <ErrorMessage message={getApiErrorMessage(markRefunded.error)} />}
        </div>
        {payment.status === 'REFUND_REQUIRED' && (
          <Button
            onClick={handleMarkRefunded}
            disabled={markRefunded.isPending}
            className="self-start"
          >
            {markRefunded.isPending ? 'Saving…' : 'Mark refunded'}
          </Button>
        )}
      </Card>
    </li>
  );
}
