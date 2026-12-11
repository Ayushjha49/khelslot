import { useMutation, useQueryClient } from '@tanstack/react-query';

import { replyToReview } from '../api/reviews-api';
import { MY_VENUE_REVIEWS_KEY, PUBLIC_REVIEWS_KEY } from '../features/reviews/review-query-keys';

/** Saves the owner's reply; both the owner's list and the public list show it. */
export function useReplyToReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ reviewId, reply }: { reviewId: string; reply: string }) =>
      replyToReview(reviewId, reply),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: MY_VENUE_REVIEWS_KEY }),
        queryClient.invalidateQueries({ queryKey: PUBLIC_REVIEWS_KEY }),
      ]);
    },
  });
}
