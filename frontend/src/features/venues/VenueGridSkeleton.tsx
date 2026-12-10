import { VenueCardSkeleton } from './VenueCardSkeleton';
import { VENUE_GRID_CLASS } from './venue-grid-class';

/** The grid's loading state: `count` grey cards in the same layout as the real ones. */
export function VenueGridSkeleton({ count }: { count: number }) {
  return (
    <div className={VENUE_GRID_CLASS} role="status" aria-label="Loading venues">
      {Array.from({ length: count }, (_, index) => (
        <VenueCardSkeleton key={index} />
      ))}
    </div>
  );
}
