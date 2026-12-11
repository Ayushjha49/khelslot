import { Link } from 'react-router';

import { getApiErrorMessage } from '../api/api-client';
import { ErrorMessage } from '../components/ErrorMessage';
import { VenueStatusBadges } from '../features/venues/VenueStatusBadges';
import { useMyVenues } from '../hooks/useMyVenues';
import { buttonClass } from '../components/ui-classes';

/** The owner's home: "My venues", in every status. */
export function OwnerHomePage() {
  const { data: venues, isPending, error } = useMyVenues();

  return (
    <div className="space-y-6">
      <title>My venues · KhelSlot</title>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-ink">My venues</h1>
        <Link to="/owner/venues/new" className={buttonClass('primary')}>
          Add venue
        </Link>
      </div>

      {isPending && <p className="text-muted">Loading your venues…</p>}
      {error && <ErrorMessage message={getApiErrorMessage(error)} />}

      {venues?.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border bg-surface p-8 text-center">
          <p className="text-muted">You haven't added a venue yet.</p>
          <p className="text-sm text-muted">
            Add one, set up its courts and prices, and it goes to an admin for approval.
          </p>
        </div>
      )}

      <ul className="grid gap-4 sm:grid-cols-2">
        {venues?.map((venue) => (
          <li
            key={venue.id}
            className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold text-ink">{venue.name}</h2>
                <VenueStatusBadges status={venue.status} isActive={venue.isActive} />
              </div>
              <p className="mt-1 text-sm text-muted">
                {venue.area}, {venue.city} · {venue._count.courts}{' '}
                {venue._count.courts === 1 ? 'court' : 'courts'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                to={`/owner/venues/${venue.id}/calendar`}
                className={buttonClass('primary', 'px-4 py-1.5')}
              >
                Calendar
              </Link>
              <Link
                to={`/owner/venues/${venue.id}/dashboard`}
                className={buttonClass('outline', 'px-4 py-1.5')}
              >
                Dashboard
              </Link>
              <Link
                to={`/owner/venues/${venue.id}`}
                className={buttonClass('ghost', 'px-4 py-1.5')}
              >
                Edit venue
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
