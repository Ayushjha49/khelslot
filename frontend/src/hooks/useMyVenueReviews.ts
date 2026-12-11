import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { listMyVenueReviews } from '../api/reviews-api';
import { myVenueReviewsKey } from '../features/reviews/review-query-keys';

/** One page of the reviews of one of my venues. */
export function useMyVenueReviews(venueId: string, page: number) {
  return useQuery({
    queryKey: myVenueReviewsKey(venueId, page),
    queryFn: () => listMyVenueReviews(venueId, page),
    placeholderData: keepPreviousData,
  });
}
