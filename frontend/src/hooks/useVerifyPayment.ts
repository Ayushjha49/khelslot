import { useMutation, useQueryClient } from '@tanstack/react-query';

import { verifyKhaltiPayment } from '../api/payments-api';
import { MY_BOOKINGS_KEY } from '../features/bookings/booking-query-keys';
import { COURT_SLOTS_KEY } from '../features/slots/slot-query-keys';

/** "Check my payment": the server asks Khalti, then every view of bookings and slots refreshes. */
export function useVerifyPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: verifyKhaltiPayment,
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: MY_BOOKINGS_KEY }),
        queryClient.invalidateQueries({ queryKey: COURT_SLOTS_KEY }),
      ]);
    },
  });
}
