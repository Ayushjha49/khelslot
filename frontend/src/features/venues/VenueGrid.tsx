import type { PublicVenueSummary } from '../../api/api-types';
import { VenueCard } from './VenueCard';
import { VENUE_GRID_CLASS } from './venue-grid-class';

/** Venue cards in a responsive grid. */
export function VenueGrid({ venues }: { venues: PublicVenueSummary[] }) {
  return (
    <ul className={VENUE_GRID_CLASS}>
      {venues.map((venue) => (
        <li key={venue.id}>
          <VenueCard venue={venue} />
        </li>
      ))}
    </ul>
  );
}
