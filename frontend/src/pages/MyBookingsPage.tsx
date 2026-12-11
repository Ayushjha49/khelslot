import { Link } from 'react-router';

import { getApiErrorMessage } from '../api/api-client';
import type { Booking } from '../api/api-types';
import { ErrorMessage } from '../components/ErrorMessage';
import { BookingCard } from '../features/bookings/BookingCard';
import { useMyBookings } from '../hooks/useMyBookings';

function BookingList({ bookings, emptyText }: { bookings: Booking[]; emptyText: string }) {
  if (bookings.length === 0) {
    return <p className="text-sm text-muted">{emptyText}</p>;
  }
  return (
    <ul className="space-y-3">
      {bookings.map((booking) => (
        <li key={booking.id}>
          <BookingCard booking={booking} />
        </li>
      ))}
    </ul>
  );
}

/** The player's bookings: what's coming up (holds and confirmed games), then the history. */
export function MyBookingsPage() {
  const { data, isPending, error } = useMyBookings();

  return (
    <div className="space-y-8">
      <title>My bookings · KhelSlot</title>
      <h1 className="text-2xl font-bold text-ink">My bookings</h1>

      {isPending && <p className="text-muted">Loading your bookings…</p>}
      {error && <ErrorMessage message={getApiErrorMessage(error)} />}

      {data && (
        <>
          <section aria-labelledby="upcoming-heading" className="space-y-3">
            <h2 id="upcoming-heading" className="text-lg font-semibold text-ink">
              Upcoming
            </h2>
            {data.upcoming.length === 0 ? (
              <p className="text-sm text-muted">
                Nothing booked yet.{' '}
                <Link to="/venues" className="text-accent-ink underline">
                  Find a court
                </Link>
              </p>
            ) : (
              <BookingList bookings={data.upcoming} emptyText="" />
            )}
          </section>

          <section aria-labelledby="past-heading" className="space-y-3">
            <h2 id="past-heading" className="text-lg font-semibold text-ink">
              Past and cancelled
            </h2>
            <BookingList bookings={data.past} emptyText="No past bookings." />
          </section>
        </>
      )}
    </div>
  );
}
