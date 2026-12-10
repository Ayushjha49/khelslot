import { useQuery } from '@tanstack/react-query';

import { getVenueDashboardStats } from '../api/owner-bookings-api';
import { venueStatsKey } from '../features/calendar/owner-query-keys';

/** Revenue, bookings, occupancy and busy hours of one of my venues. */
export function useVenueStats(venueId: string) {
  return useQuery({
    queryKey: venueStatsKey(venueId),
    queryFn: () => getVenueDashboardStats(venueId),
  });
}
