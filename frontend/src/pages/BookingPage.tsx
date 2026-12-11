import { useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';

import { getApiErrorMessage } from '../api/api-client';
import { Button } from '../components/Button';
import { ErrorMessage } from '../components/ErrorMessage';
import { myBookingKey } from '../features/bookings/booking-query-keys';
import { BookingStatusBadge } from '../features/bookings/BookingStatusBadge';
import { ReviewForm } from '../features/reviews/ReviewForm';
import { ReviewStars } from '../features/reviews/ReviewStars';
import { HoldCountdown } from '../features/bookings/HoldCountdown';
import { CheckPaymentButton } from '../features/payments/CheckPaymentButton';
import { RefundNotice } from '../features/payments/RefundNotice';
import { useBooking } from '../hooks/useBooking';
import { useCancelBooking } from '../hooks/useCancelBooking';
import { usePayWithKhalti } from '../hooks/usePayWithKhalti';
import { formatKathmanduTimeRange } from '../lib/kathmandu-date';
import { formatRupees } from '../lib/money';

/**
 * One booking. Right after "Hold this slot" the player lands here: a countdown for the hold,
 * "Pay with Khalti", and a way to let the slot go.
 */
export function BookingPage() {
  const { bookingId = '' } = useParams();
  const queryClient = useQueryClient();
  const { data: booking, isPending, error } = useBooking(bookingId);
  const cancel = useCancelBooking();
  const pay = usePayWithKhalti();

  if (isPending) return <p className="text-muted">Loading booking…</p>;
  if (error) return <ErrorMessage message={getApiErrorMessage(error)} />;

  // Set only while the hold runs; the API reports a lapsed hold as EXPIRED.
  const holdExpiresAt = booking.status === 'PENDING' ? booking.holdExpiresAt : null;
  const isHeld = holdExpiresAt !== null;

  function handleCancel() {
    const question = isHeld
      ? 'Release this slot? Someone else will be able to book it.'
      : 'Cancel this booking?';
    if (window.confirm(question)) cancel.mutate(bookingId);
  }

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <title>Booking · KhelSlot</title>
      <Link to="/bookings" className="text-sm text-accent-ink underline">
        ← My bookings
      </Link>

      <div className="space-y-4 rounded-2xl border border-border bg-surface p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h1 className="text-xl font-bold text-ink">{booking.venue.name}</h1>
          <BookingStatusBadge status={booking.status} />
        </div>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-muted">Court</dt>
          <dd>{booking.court.name}</dd>
          <dt className="text-muted">When</dt>
          <dd>{formatKathmanduTimeRange(booking.startsAt, booking.endsAt)}</dd>
          <dt className="text-muted">Where</dt>
          <dd>{booking.venue.address}</dd>
          <dt className="text-muted">Price</dt>
          <dd className="font-semibold">{formatRupees(booking.pricePaisa)}</dd>
        </dl>

        {holdExpiresAt && (
          <div className="space-y-3 rounded-xl bg-warning-soft p-4">
            <HoldCountdown
              holdExpiresAt={holdExpiresAt}
              // The server has the final word: refetch, and it reports EXPIRED.
              onExpire={() =>
                void queryClient.invalidateQueries({ queryKey: myBookingKey(booking.id) })
              }
            />
            <Button onClick={() => pay.mutate(bookingId)} disabled={pay.isPending || pay.isSuccess}>
              {pay.isPending || pay.isSuccess ? 'Opening Khalti…' : 'Pay with Khalti'}
            </Button>
            {pay.error && <ErrorMessage message={getApiErrorMessage(pay.error)} />}
          </div>
        )}

        {/* Paid but never checked (tab closed on Khalti's page): also works after the hold ran out. */}
        {booking.latestPayment?.status === 'INITIATED' && (
          <CheckPaymentButton pidx={booking.latestPayment.pidx} />
        )}
        {(booking.latestPayment?.status === 'REFUND_REQUIRED' ||
          booking.latestPayment?.status === 'REFUNDED') && (
          <RefundNotice
            isRefunded={booking.latestPayment.status === 'REFUNDED'}
            bookingStatus={booking.status}
            amountPaisa={booking.latestPayment.amountPaisa}
          />
        )}

        {booking.status === 'EXPIRED' && (
          <p className="text-sm text-muted">
            The 10-minute hold ran out, so the slot was released.{' '}
            <Link
              to={`/venues/${booking.venue.slug}?court=${booking.court.id}`}
              className="text-accent-ink underline"
            >
              Book again
            </Link>
          </p>
        )}

        {booking.canReview && <ReviewForm bookingId={booking.id} venueName={booking.venue.name} />}
        {booking.review?.removedAt && (
          <p className="text-sm text-muted">
            Your review of this game was removed by a moderator for breaking the review rules.
          </p>
        )}
        {booking.review && !booking.review.removedAt && (
          <p className="text-sm text-muted">
            You rated this game <ReviewStars rating={booking.review.rating} />.{' '}
            <Link
              to={`/venues/${booking.venue.slug}#reviews`}
              className="text-accent-ink underline"
            >
              See the venue's reviews
            </Link>
          </p>
        )}

        {cancel.error && <ErrorMessage message={getApiErrorMessage(cancel.error)} />}

        {booking.canCancel && (
          <Button variant="danger" onClick={handleCancel} disabled={cancel.isPending}>
            {cancel.isPending ? 'Cancelling…' : isHeld ? 'Release slot' : 'Cancel booking'}
          </Button>
        )}
        {booking.status === 'CONFIRMED' && !booking.canCancel && (
          <p className="text-xs text-muted">
            Online cancellation closes 6 hours before the game. Please call the venue.
          </p>
        )}
      </div>
    </div>
  );
}
