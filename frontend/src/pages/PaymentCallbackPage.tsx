import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router';

import { getApiErrorMessage } from '../api/api-client';
import type { PaymentVerification } from '../api/api-types';
import { verifyKhaltiPayment } from '../api/payments-api';
import { Button } from '../components/Button';
import { ErrorMessage } from '../components/ErrorMessage';
import { MY_BOOKINGS_KEY } from '../features/bookings/booking-query-keys';
import { paymentVerificationKey } from '../features/payments/payment-query-keys';
import { RefundNotice } from '../features/payments/RefundNotice';
import { COURT_SLOTS_KEY } from '../features/slots/slot-query-keys';
import { formatKathmanduTimeRange } from '../lib/kathmandu-date';
import { formatRupees } from '../lib/money';
import { buttonClass } from '../components/ui-classes';

/**
 * Khalti's return_url. Khalti appends ?pidx=…&status=…&amount=… but only `pidx` is used: the
 * server asks Khalti what really happened. A query, not a mutation, because verify is idempotent
 * on the server: running it again (a refresh, React's StrictMode double effect) is harmless.
 */
export function PaymentCallbackPage() {
  const [searchParams] = useSearchParams();
  const pidx = searchParams.get('pidx') ?? '';
  const queryClient = useQueryClient();

  const { data, error, isPending, isFetching, refetch } = useQuery({
    queryKey: paymentVerificationKey(pidx),
    queryFn: () => verifyKhaltiPayment(pidx),
    enabled: pidx !== '',
    staleTime: Infinity,
    retry: false,
  });

  // Whatever happened, the player's bookings and the slot grids may have changed.
  useEffect(() => {
    if (!data) return;
    void queryClient.invalidateQueries({ queryKey: MY_BOOKINGS_KEY });
    void queryClient.invalidateQueries({ queryKey: COURT_SLOTS_KEY });
  }, [data, queryClient]);

  if (pidx === '') {
    return <ErrorMessage message="This page needs a payment reference from Khalti." />;
  }

  return (
    <div className="mx-auto max-w-lg space-y-4 rounded-2xl border border-border bg-surface p-6">
      <title>Payment · KhelSlot</title>
      {isPending ? (
        <p className="text-muted" role="status">
          Checking your payment with Khalti…
        </p>
      ) : error ? (
        <div className="space-y-3">
          <h1 className="text-xl font-bold text-ink">We couldn't check your payment</h1>
          <ErrorMessage message={getApiErrorMessage(error)} />
          <Button onClick={() => void refetch()} disabled={isFetching}>
            Try again
          </Button>
        </div>
      ) : (
        <PaymentOutcome result={data} onCheckAgain={() => void refetch()} isChecking={isFetching} />
      )}
    </div>
  );
}

type PaymentOutcomeProps = {
  result: PaymentVerification;
  onCheckAgain: () => void;
  isChecking: boolean;
};

function PaymentOutcome({ result, onCheckAgain, isChecking }: PaymentOutcomeProps) {
  const { payment, booking } = result;
  const bookingLink = (
    <Link to={`/bookings/${booking.id}`} className="font-medium text-accent-ink underline">
      Go to your booking
    </Link>
  );
  const summary = (
    <p className="text-sm text-ink">
      {booking.venue.name} · {booking.court.name}
      <br />
      {formatKathmanduTimeRange(booking.startsAt, booking.endsAt)} ·{' '}
      {formatRupees(booking.pricePaisa)}
    </p>
  );

  switch (payment.status) {
    case 'COMPLETED':
      return (
        <div className="space-y-3">
          <h1 className="text-xl font-bold text-accent-ink">Payment received. You're booked!</h1>
          {summary}
          {payment.transactionId && (
            <p className="text-xs text-muted">Khalti transaction: {payment.transactionId}</p>
          )}
          {bookingLink}
        </div>
      );
    case 'REFUND_REQUIRED':
    case 'REFUNDED':
      return (
        <div className="space-y-3">
          <h1 className="text-xl font-bold text-ink">Payment received, booking not confirmed</h1>
          {summary}
          <RefundNotice
            bookingStatus={booking.status}
            amountPaisa={payment.amountPaisa}
            isRefunded={payment.status === 'REFUNDED'}
          />
          {bookingLink}
        </div>
      );
    case 'INITIATED':
      return (
        <div className="space-y-3">
          <h1 className="text-xl font-bold text-ink">Khalti hasn't confirmed this payment yet</h1>
          <p className="text-sm text-ink">
            If money left your account, wait a moment and check again. Nothing has been charged
            twice.
          </p>
          <Button onClick={onCheckAgain} disabled={isChecking}>
            {isChecking ? 'Checking…' : 'Check again'}
          </Button>
        </div>
      );
    default: {
      // CANCELLED (on Khalti's page) or FAILED (the link expired): nothing was paid.
      const canRetry = booking.status === 'PENDING';
      return (
        <div className="space-y-3">
          <h1 className="text-xl font-bold text-ink">
            {payment.status === 'CANCELLED' ? 'Payment cancelled' : 'Payment not completed'}
          </h1>
          {summary}
          <p className="text-sm text-ink">
            Nothing was charged.{' '}
            {canRetry
              ? 'Your slot is still on hold, so you can try again.'
              : 'The hold on this slot has ended; pick a slot again to book.'}
          </p>
          {canRetry ? (
            <Link to={`/bookings/${booking.id}`} className={buttonClass('primary')}>
              Try paying again
            </Link>
          ) : (
            <Link
              to={`/venues/${booking.venue.slug}?court=${booking.court.id}`}
              className="font-medium text-accent-ink underline"
            >
              Pick another slot
            </Link>
          )}
        </div>
      );
    }
  }
}
