import { useQuery } from '@tanstack/react-query';

import { getPublicVenue } from '../api/venues-api';
import { publicVenueKey } from '../features/venues/venue-query-keys';

/** One public venue by its slug (the part of the URL after /venues/). */
export function usePublicVenue(slug: string) {
  return useQuery({ queryKey: publicVenueKey(slug), queryFn: () => getPublicVenue(slug) });
}
