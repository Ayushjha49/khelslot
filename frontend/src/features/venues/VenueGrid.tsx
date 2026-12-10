import type { PublicVenueSummary } from '../../api/api-types';
import { VenueCard } from './VenueCard';
import { VENUE_GRID_CLASS } from './venue-grid-class';

type VenueGridProps = {
  venues: PublicVenueSummary[];
  /** Kathmandu date the cards should open the slot grid on, if the player picked one. */
  date?: string;
};

/** Venue cards in a responsive grid. */
export function VenueGrid({ venues, date }: VenueGridProps) {
  return (
    <ul className={VENUE_GRID_CLASS}>
      {venues.map((venue) => (
        <li key={venue.id}>
          <VenueCard venue={venue} date={date} />
        </li>
      ))}
    </ul>
  );
}
