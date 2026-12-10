import { Link } from 'react-router';

import type { PublicVenueSummary } from '../../api/api-types';
import { formatRupees } from '../../lib/money';
import { VenueImage } from './VenueImage';
import { VenueRating } from './VenueRating';

const MAX_AMENITIES_SHOWN = 3;

type VenueCardProps = {
  venue: PublicVenueSummary;
  /** Open the venue page on this Kathmandu date's slots (picked in the landing page search). */
  date?: string;
};

/** One venue in the public list. The whole card is one link to the venue's page. */
export function VenueCard({ venue, date }: VenueCardProps) {
  const hiddenAmenities = venue.amenities.length - MAX_AMENITIES_SHOWN;
  const href = date
    ? `/venues/${venue.slug}?${new URLSearchParams({ date })}`
    : `/venues/${venue.slug}`;

  return (
    <Link
      to={href}
      className="group block h-full overflow-hidden rounded-2xl border border-border bg-surface transition-colors hover:border-ink/30"
    >
      <VenueImage
        url={venue.images[0]}
        venueName={venue.name}
        widthPx={600}
        className="aspect-video w-full"
      />
      <div className="space-y-2 p-4">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg leading-tight font-bold text-ink group-hover:text-accent-ink">
            {venue.name}
          </h2>
          {venue.startingPricePaisa !== null && (
            <p className="shrink-0 text-right text-sm text-muted">
              from{' '}
              <span className="font-semibold text-ink">
                {formatRupees(venue.startingPricePaisa)}
              </span>
              /hr
            </p>
          )}
        </div>
        <p className="text-sm text-muted">
          {venue.area}, {venue.city} · {venue.courtCount}{' '}
          {venue.courtCount === 1 ? 'court' : 'courts'}
        </p>
        <div>
          <VenueRating averageRating={venue.averageRating} reviewCount={venue.reviewCount} />
        </div>
        {venue.amenities.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {venue.amenities.slice(0, MAX_AMENITIES_SHOWN).map((amenity) => (
              <li key={amenity} className="rounded-full bg-bg px-2.5 py-0.5 text-xs text-ink">
                {amenity}
              </li>
            ))}
            {hiddenAmenities > 0 && (
              <li className="px-1 py-0.5 text-xs text-muted">+{hiddenAmenities} more</li>
            )}
          </ul>
        )}
      </div>
    </Link>
  );
}
