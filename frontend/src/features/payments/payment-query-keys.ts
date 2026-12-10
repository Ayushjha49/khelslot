/** One cache entry per Khalti payment: the server's verdict for that pidx. */
export function paymentVerificationKey(pidx: string) {
  return ['payment-verification', pidx] as const;
}
