import { useMutation, useQueryClient } from '@tanstack/react-query';

import { cancelBooking } from '../api/bookings-api';
import { MY_BOOKINGS_KEY } from '../features/bookings/booking-query-keys';
import { COURT_SLOTS_KEY } from '../features/slots/slot-query-keys';

/** Cancels a booking, then refreshes everything that shows it: the player's lists and the slot grids. */
export function useCancelBooking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: cancelBooking,
    onSettled: async () => {
      // onSettled, not onSuccess: a 409 ("this booking just changed") means our copy is stale too.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: MY_BOOKINGS_KEY }),
        queryClient.invalidateQueries({ queryKey: COURT_SLOTS_KEY }),
      ]);
    },
  });
}
