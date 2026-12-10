/** Shown when money arrived but no booking could be given for it (slot taken, booking cancelled). */
export function RefundNotice() {
  return (
    <p role="status" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
      We received your Khalti payment, but this booking couldn't be confirmed with it (the slot was
      taken or the booking was cancelled). The amount will be refunded to your Khalti account.
    </p>
  );
}
