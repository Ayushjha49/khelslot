import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { listPublicVenues, type PublicVenueQuery } from '../api/venues-api';
import { publicVenueListKey } from '../features/venues/venue-query-keys';

/** One page of the public venue list for the given filters. */
export function usePublicVenues(query: PublicVenueQuery) {
  return useQuery({
    queryKey: publicVenueListKey(query),
    queryFn: () => listPublicVenues(query),
    // While the next page / new filter loads, keep showing the previous results (dimmed) instead
    // of flashing back to skeletons on every click.
    placeholderData: keepPreviousData,
  });
}
