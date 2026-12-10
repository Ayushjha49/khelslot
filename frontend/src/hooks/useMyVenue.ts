import { useQuery } from '@tanstack/react-query';

import { getMyVenue } from '../api/venues-api';
import { myVenueKey } from '../features/venues/venue-query-keys';

/** One of my venues with its courts, hours and prices. */
export function useMyVenue(venueId: string) {
  return useQuery({ queryKey: myVenueKey(venueId), queryFn: () => getMyVenue(venueId) });
}
