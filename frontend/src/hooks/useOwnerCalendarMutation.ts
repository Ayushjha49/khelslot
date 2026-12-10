import { useMutation, useQueryClient } from '@tanstack/react-query';

import { VENUE_CALENDAR_KEY, VENUE_STATS_KEY } from '../features/calendar/owner-query-keys';
import { COURT_SLOTS_KEY } from '../features/slots/slot-query-keys';

/**
 * Any owner change to a court's timeline (walk-in, block, attendance mark, cancel), followed by a
 * refresh of everything that shows it: the calendar, the stats, and the public slot grids.
 */
export function useOwnerCalendarMutation<TInput, TResult>(
  mutationFn: (input: TInput) => Promise<TResult>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    // onSettled, not onSuccess: a 409 ("someone just took this slot") means our copy is stale too.
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: VENUE_CALENDAR_KEY }),
        queryClient.invalidateQueries({ queryKey: VENUE_STATS_KEY }),
        queryClient.invalidateQueries({ queryKey: COURT_SLOTS_KEY }),
      ]);
    },
  });
}
