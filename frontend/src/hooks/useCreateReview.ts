import { useMutation, useQueryClient } from '@tanstack/react-query';

import { createReview } from '../api/reviews-api';
import { MY_BOOKINGS_KEY } from '../features/bookings/booking-query-keys';
import { PUBLIC_REVIEWS_KEY } from '../features/reviews/review-query-keys';
import { PUBLIC_VENUES_KEY } from '../features/venues/venue-query-keys';

/**
 * Posts a review, then refreshes what shows it: the booking (canReview → false), the venue's
 * review list, and venue cards/pages (their average and count changed).
 */
export function useCreateReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createReview,
    // onSettled: a 409 "already reviewed" (another tab) also means our booking copy is stale.
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: MY_BOOKINGS_KEY }),
        queryClient.invalidateQueries({ queryKey: PUBLIC_REVIEWS_KEY }),
        queryClient.invalidateQueries({ queryKey: PUBLIC_VENUES_KEY }),
      ]);
    },
  });
}
