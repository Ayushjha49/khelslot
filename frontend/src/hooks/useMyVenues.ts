import { useQuery } from '@tanstack/react-query';

import { listMyVenues } from '../api/venues-api';
import { MY_VENUES_KEY } from '../features/venues/venue-query-keys';

/** The logged-in owner's venues, any status. */
export function useMyVenues() {
  return useQuery({ queryKey: MY_VENUES_KEY, queryFn: listMyVenues });
}
