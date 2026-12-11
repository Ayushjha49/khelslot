import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { listVenueReviews } from '../api/reviews-api';
import { publicVenueReviewsKey } from '../features/reviews/review-query-keys';

/** One page of a public venue's reviews. The previous page stays on screen while the next loads. */
export function useVenueReviews(slug: string, page: number) {
  return useQuery({
    queryKey: publicVenueReviewsKey(slug, page),
    queryFn: () => listVenueReviews(slug, page),
    placeholderData: keepPreviousData,
  });
}
