import { Link } from 'react-router';

import type { Booking } from '../../api/api-types';
import { formatKathmanduTimeRange } from '../../lib/kathmandu-date';
import { formatRupees } from '../../lib/money';
import { BookingStatusBadge } from './BookingStatusBadge';

/** One row of "My bookings"; the whole card links to the booking's page. */
export function BookingCard({ booking }: { booking: Booking }) {
  return (
    <Link
      to={`/bookings/${booking.id}`}
      className="block rounded-lg border border-slate-200 bg-white p-4 hover:border-emerald-600"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="font-semibold text-slate-900">
          {booking.venue.name} · {booking.court.name}
        </h3>
        <BookingStatusBadge status={booking.status} />
      </div>
      <p className="mt-1 text-sm text-slate-600">
        {formatKathmanduTimeRange(booking.startsAt, booking.endsAt)}
      </p>
      <p className="text-sm font-medium text-slate-900">{formatRupees(booking.pricePaisa)}</p>
    </Link>
  );
}
