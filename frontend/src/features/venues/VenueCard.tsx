import { Link } from 'react-router';

import type { PublicVenueSummary } from '../../api/api-types';
import { formatRupees } from '../../lib/money';
import { VenueImage } from './VenueImage';
import { VenueRating } from './VenueRating';

const MAX_AMENITIES_SHOWN = 3;

/** One venue in the public list. The whole card is one link to the venue's page. */
export function VenueCard({ venue }: { venue: PublicVenueSummary }) {
  const hiddenAmenities = venue.amenities.length - MAX_AMENITIES_SHOWN;

  return (
    <Link
      to={`/venues/${venue.slug}`}
      className="group block overflow-hidden rounded-lg border border-slate-200 bg-white hover:border-emerald-600 focus:ring-2 focus:ring-emerald-600/40 focus:outline-none"
    >
      <VenueImage
        url={venue.images[0]}
        venueName={venue.name}
        widthPx={600}
        className="aspect-video w-full"
      />
      <div className="space-y-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-semibold text-slate-900 group-hover:text-emerald-700">
            {venue.name}
          </h2>
          {venue.startingPricePaisa !== null && (
            <p className="shrink-0 text-right text-sm text-slate-600">
              from{' '}
              <span className="font-semibold text-slate-900">
                {formatRupees(venue.startingPricePaisa)}
              </span>
              /hr
            </p>
          )}
        </div>
        <p className="text-sm text-slate-600">
          {venue.area}, {venue.city} · {venue.courtCount}{' '}
          {venue.courtCount === 1 ? 'court' : 'courts'}
        </p>
        <VenueRating averageRating={venue.averageRating} reviewCount={venue.reviewCount} />
        {venue.amenities.length > 0 && (
          <ul className="flex flex-wrap gap-1">
            {venue.amenities.slice(0, MAX_AMENITIES_SHOWN).map((amenity) => (
              <li
                key={amenity}
                className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700"
              >
                {amenity}
              </li>
            ))}
            {hiddenAmenities > 0 && (
              <li className="px-1 py-0.5 text-xs text-slate-500">+{hiddenAmenities} more</li>
            )}
          </ul>
        )}
      </div>
    </Link>
  );
}
