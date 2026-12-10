/**
 * What a Khalti lookup status means for us. Pure, unit-tested.
 *
 * Khalti's rule (docs.khalti.com, Web Checkout → lookup): "Only the status with Completed must be
 * treated as success." Canceled / Expired / Failed are failures. "For status other than these,
 * hold the transaction and contact KHALTI team." So:
 *
 *   Completed            → PAID        (confirm the booking, if we still can)
 *   User canceled        → CANCELLED   (the player gave up on Khalti's page; the hold keeps running)
 *   Expired              → FAILED      (the link ran out without payment)
 *   anything else        → UNSETTLED   (Pending, Initiated, Refunded, Partially Refunded, or a status
 *                                       we've never seen): change nothing, check again later
 *
 * The docs name "Canceled" and "Failed" in their advice but list "User canceled" as the actual
 * value, so all three spellings count as failure here.
 */
export type KhaltiOutcome = 'PAID' | 'CANCELLED' | 'FAILED' | 'UNSETTLED';

export function interpretKhaltiStatus(status: string): KhaltiOutcome {
  switch (status) {
    case 'Completed':
      return 'PAID';
    case 'User canceled':
    case 'Canceled':
      return 'CANCELLED';
    case 'Expired':
    case 'Failed':
      return 'FAILED';
    default:
      return 'UNSETTLED';
  }
}
