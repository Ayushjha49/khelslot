import { useMutation } from '@tanstack/react-query';

import { initiateKhaltiPayment } from '../api/payments-api';

/**
 * Gets a payment link and leaves the app for Khalti's page. Khalti sends the player back to
 * /payment/callback when they're done. `assign` (not `replace`) keeps the booking page in history,
 * so the browser's Back button from Khalti returns here.
 */
export function usePayWithKhalti() {
  return useMutation({
    mutationFn: initiateKhaltiPayment,
    onSuccess: (link) => {
      window.location.assign(link.paymentUrl);
    },
  });
}
