import type { BookingStatus } from '../../api/api-types';
import { formatRupees } from '../../lib/money';

type RefundNoticeProps = {
  /** The booking the refunded payment belongs to. */
  bookingStatus: BookingStatus;
  /** What the player paid, i.e. what comes back. */
  amountPaisa: number;
  /** True once an admin has sent the money back (payment status REFUNDED). */
  isRefunded?: boolean;
};

/** Shown when a payment is owed back (REFUND_REQUIRED) or has been refunded (REFUNDED). */
export function RefundNotice({
  bookingStatus,
  amountPaisa,
  isRefunded = false,
}: RefundNoticeProps) {
  if (isRefunded) {
    return (
      <p role="status" className="rounded-xl bg-accent-soft p-3 text-sm text-accent-ink">
        Your payment of {formatRupees(amountPaisa)} has been refunded to your Khalti account.
      </p>
    );
  }
  return (
    <p role="status" className="rounded-xl bg-warning-soft p-3 text-sm text-warning-ink">
      {bookingStatus === 'CANCELLED'
        ? // The player cancelled the booking themselves (paid, then cancelled before the deadline).
          `You cancelled this booking. Your payment of ${formatRupees(amountPaisa)} will be refunded to your Khalti account.`
        : // A late payment for a slot someone else took after the hold ran out.
          "We received your Khalti payment, but this booking couldn't be confirmed with it (the slot was taken or the booking was cancelled). The amount will be refunded to your Khalti account."}
    </p>
  );
}
