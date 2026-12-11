import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { type AdminReviewQuery, listAdminReviews } from '../api/admin-api';
import { adminReviewsKey } from '../features/admin/admin-query-keys';

/** One page of reviews for the admin, filtered. The previous page stays on screen while the next loads. */
export function useAdminReviews(query: AdminReviewQuery) {
  return useQuery({
    queryKey: adminReviewsKey(query),
    queryFn: () => listAdminReviews(query),
    placeholderData: keepPreviousData,
  });
}
