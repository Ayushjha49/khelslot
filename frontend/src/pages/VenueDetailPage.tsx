import axios from 'axios';
import { Link, useParams } from 'react-router';

import { getApiErrorMessage } from '../api/api-client';
import { Button } from '../components/Button';
import { ErrorMessage } from '../components/ErrorMessage';
import { COURT_TYPE_OPTIONS } from '../features/courts/court-schemas';
import { CourtAvailability } from '../features/slots/CourtAvailability';
import { VenueGallery } from '../features/venues/VenueGallery';
import { VenueRating } from '../features/venues/VenueRating';
import { usePublicVenue } from '../hooks/usePublicVenue';
import { formatRupees } from '../lib/money';

const COURT_TYPE_LABELS = Object.fromEntries(
  COURT_TYPE_OPTIONS.map((option) => [option.value, option.label]),
);

const backLink = (
  <Link to="/venues" className="text-sm text-emerald-700 hover:underline">
    ‹ All venues
  </Link>
);

/** /venues/:slug: one public venue. The slug makes the URL readable and shareable. */
export function VenueDetailPage() {
  const { slug = '' } = useParams();
  const { data: venue, isPending, error, refetch } = usePublicVenue(slug);

  if (isPending) {
    return (
      <div className="animate-pulse space-y-4" role="status" aria-label="Loading venue">
        <div className="h-6 w-1/2 rounded bg-slate-200" />
        <div className="aspect-video w-full rounded-lg bg-slate-200" />
        <div className="h-4 w-2/3 rounded bg-slate-200" />
      </div>
    );
  }

  if (error) {
    // Pending/hidden venues answer 404 too, so they look exactly like ones that don't exist.
    const isNotFound = axios.isAxiosError(error) && error.response?.status === 404;
    return (
      <div className="space-y-4">
        {backLink}
        {isNotFound ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
            <title>Venue not found · KhelSlot</title>
            <h1 className="text-lg font-semibold text-slate-900">Venue not found</h1>
            <p className="text-slate-600">It may have been removed, or the link is wrong.</p>
          </div>
        ) : (
          <>
            <ErrorMessage message={getApiErrorMessage(error)} />
            <Button variant="secondary" onClick={() => void refetch()}>
              Try again
            </Button>
          </>
        )}
      </div>
    );
  }

  const hasLocation = venue.lat !== null && venue.lng !== null;

  return (
    <article className="space-y-6">
      <title>{`${venue.name} · Futsal in ${venue.area} · KhelSlot`}</title>
      <meta name="description" content={venue.description} />
      {backLink}

      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{venue.name}</h1>
        <p className="text-slate-600">
          {venue.address} · {venue.area}, {venue.city}
        </p>
        <VenueRating averageRating={venue.averageRating} reviewCount={venue.reviewCount} />
      </header>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        {/* key: a different venue starts its gallery at the first photo again. */}
        <VenueGallery key={venue.slug} images={venue.images} venueName={venue.name} />

        <aside className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 lg:self-start">
          {venue.startingPricePaisa !== null && (
            <p className="text-slate-600">
              From{' '}
              <span className="text-2xl font-bold text-slate-900">
                {formatRupees(venue.startingPricePaisa)}
              </span>{' '}
              per hour
            </p>
          )}
          <p className="text-sm text-slate-500">
            Prices can be higher in peak hours. See each slot's price under Availability.
          </p>
          <dl className="space-y-2 text-sm">
            <div>
              <dt className="font-medium text-slate-700">Phone</dt>
              <dd>
                <a href={`tel:${venue.phone}`} className="text-emerald-700 hover:underline">
                  {venue.phone}
                </a>
              </dd>
            </div>
            {hasLocation && (
              <div>
                <dt className="font-medium text-slate-700">Location</dt>
                <dd>
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${venue.lat}&mlon=${venue.lng}#map=17/${venue.lat}/${venue.lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-emerald-700 hover:underline"
                  >
                    Open in map ↗
                  </a>
                </dd>
              </div>
            )}
          </dl>
        </aside>
      </div>

      {venue.courts.length > 0 && (
        <section className="space-y-3" aria-labelledby="availability-heading">
          <h2 id="availability-heading" className="text-lg font-semibold text-slate-900">
            Availability
          </h2>
          <CourtAvailability courts={venue.courts} />
        </section>
      )}

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900">About</h2>
        <p className="whitespace-pre-line text-slate-700">{venue.description}</p>
      </section>

      {venue.amenities.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-slate-900">Amenities</h2>
          <ul className="flex flex-wrap gap-2">
            {venue.amenities.map((amenity) => (
              <li
                key={amenity}
                className="rounded-full bg-emerald-50 px-3 py-1 text-sm text-emerald-800"
              >
                {amenity}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900">Courts</h2>
        {venue.courts.length === 0 ? (
          <p className="text-slate-600">No courts are open for booking yet.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {venue.courts.map((court) => (
              <li key={court.id} className="rounded-lg border border-slate-200 bg-white p-4">
                <h3 className="font-semibold text-slate-900">{court.name}</h3>
                <p className="text-sm text-slate-600">
                  {COURT_TYPE_LABELS[court.type]} · {court.surface} · {court.slotDurationMinutes}
                  -min slots
                </p>
                {court.startingPricePaisa !== null && (
                  <p className="mt-1 text-sm text-slate-700">
                    from {formatRupees(court.startingPricePaisa)}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </article>
  );
}
