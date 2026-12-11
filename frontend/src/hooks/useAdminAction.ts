import { useMutation, useQueryClient } from '@tanstack/react-query';

import { ADMIN_KEY } from '../features/admin/admin-query-keys';
import { PUBLIC_REVIEWS_KEY } from '../features/reviews/review-query-keys';
import { PUBLIC_VENUES_KEY } from '../features/venues/venue-query-keys';

/**
 * Any admin decision (approve, deactivate, remove a review, mark refunded). Afterwards every admin
 * query is refetched, and so are the public venue and review caches: approving a venue or removing
 * a review changes what this browser would show on the public pages too.
 */
export function useAdminAction<Input, Result>(action: (input: Input) => Promise<Result>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: action,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ADMIN_KEY }),
        queryClient.invalidateQueries({ queryKey: PUBLIC_VENUES_KEY }),
        queryClient.invalidateQueries({ queryKey: PUBLIC_REVIEWS_KEY }),
      ]),
  });
}
