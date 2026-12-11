import { Link } from 'react-router';

import type { Booking } from '../../api/api-types';
import { formatKathmanduTimeRange } from '../../lib/kathmandu-date';
import { formatRupees } from '../../lib/money';
import { ReviewStars } from '../reviews/ReviewStars';
import { BookingStatusBadge } from './BookingStatusBadge';

/** One row of "My bookings"; the whole card links to the booking's page. */
export function BookingCard({ booking }: { booking: Booking }) {
  return (
    <Link
      to={`/bookings/${booking.id}`}
      className="block rounded-2xl border border-border bg-surface p-4 hover:border-accent-ink"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="font-semibold text-ink">
          {booking.venue.name} · {booking.court.name}
        </h3>
        <BookingStatusBadge status={booking.status} />
      </div>
      <p className="mt-1 text-sm text-muted">
        {formatKathmanduTimeRange(booking.startsAt, booking.endsAt)}
      </p>
      <p className="text-sm font-medium text-ink">{formatRupees(booking.pricePaisa)}</p>
      {/* The form itself is on the booking page: no form inside a link. */}
      {booking.canReview && (
        <p className="mt-2 text-sm font-medium text-accent-ink">Rate this game ›</p>
      )}
      {booking.review && !booking.review.removedAt && (
        <p className="mt-2 text-sm text-muted">
          You rated it <ReviewStars rating={booking.review.rating} />
        </p>
      )}
    </Link>
  );
}
