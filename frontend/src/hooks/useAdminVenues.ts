import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { type AdminVenueQuery, listAdminVenues } from '../api/admin-api';
import { adminVenuesKey } from '../features/admin/admin-query-keys';

/** One page of venues for the admin, filtered. The previous page stays on screen while the next loads. */
export function useAdminVenues(query: AdminVenueQuery) {
  return useQuery({
    queryKey: adminVenuesKey(query),
    queryFn: () => listAdminVenues(query),
    placeholderData: keepPreviousData,
  });
}
