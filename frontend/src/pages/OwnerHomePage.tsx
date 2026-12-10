import { Link } from 'react-router';

import { getApiErrorMessage } from '../api/api-client';
import { ErrorMessage } from '../components/ErrorMessage';
import { VenueStatusBadges } from '../features/venues/VenueStatusBadges';
import { useMyVenues } from '../hooks/useMyVenues';

/** The owner's home: "My venues", in every status. */
export function OwnerHomePage() {
  const { data: venues, isPending, error } = useMyVenues();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-slate-900">My venues</h1>
        <Link
          to="/owner/venues/new"
          className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
        >
          Add venue
        </Link>
      </div>

      {isPending && <p className="text-slate-500">Loading your venues…</p>}
      {error && <ErrorMessage message={getApiErrorMessage(error)} />}

      {venues?.length === 0 && (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="text-slate-600">You haven't added a venue yet.</p>
          <p className="text-sm text-slate-500">
            Add one, set up its courts and prices, and it goes to an admin for approval.
          </p>
        </div>
      )}

      <ul className="grid gap-4 sm:grid-cols-2">
        {venues?.map((venue) => (
          <li key={venue.id}>
            <Link
              to={`/owner/venues/${venue.id}`}
              className="block rounded-lg border border-slate-200 bg-white p-4 hover:border-emerald-600"
            >
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold text-slate-900">{venue.name}</h2>
                <VenueStatusBadges status={venue.status} isActive={venue.isActive} />
              </div>
              <p className="mt-1 text-sm text-slate-600">
                {venue.area}, {venue.city} · {venue._count.courts}{' '}
                {venue._count.courts === 1 ? 'court' : 'courts'}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
