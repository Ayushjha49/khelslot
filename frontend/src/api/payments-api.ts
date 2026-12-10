import { apiClient } from './api-client';
import type { ApiSuccess, KhaltiPaymentLink, PaymentVerification } from './api-types';

/** Asks the server for a Khalti payment link. Only the booking id is sent: the server knows the price. */
export async function initiateKhaltiPayment(bookingId: string): Promise<KhaltiPaymentLink> {
  const response = await apiClient.post<ApiSuccess<KhaltiPaymentLink>>(
    '/payments/khalti/initiate',
    { bookingId },
  );
  return response.data.data;
}

/**
 * Asks the server to check a payment with Khalti. Only the pidx is sent: the status and amount in
 * Khalti's redirect URL can be edited by anyone, so the server never takes them from us.
 */
export async function verifyKhaltiPayment(pidx: string): Promise<PaymentVerification> {
  const response = await apiClient.post<ApiSuccess<PaymentVerification>>(
    '/payments/khalti/verify',
    { pidx },
  );
  return response.data.data;
}
