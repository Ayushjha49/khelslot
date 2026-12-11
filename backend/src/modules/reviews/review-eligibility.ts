import { BookingSource, BookingStatus } from '../../generated/prisma/client.js';
import type { RuleCheck } from '../bookings/booking-status.js';

type ReviewableBooking = {
  status: BookingStatus;
  source: BookingSource;
  review: { id: string } | null;
};

/**
 * Can the booking's player review the venue? Pure, so it's unit-tested without a DB and shared by
 * the POST /api/reviews guard and the booking view's `canReview` flag (the UI never re-implements it).
 *
 *   - only COMPLETED bookings: the player provably played there. A confirmed booking that hasn't
 *     been marked yet becomes COMPLETED 24 h after it ends (jobs/complete-bookings.job.ts);
 *   - only ONLINE bookings: a walk-in has no player account to review with;
 *   - one review per booking (the unique index on reviews.booking_id backs this up).
 *
 * "Is it YOUR booking" is not checked here: getOwnedBookingOrThrow does that first (403).
 */
export function checkReviewEligibility(booking: ReviewableBooking): RuleCheck {
  if (booking.source !== BookingSource.ONLINE) {
    return {
      isAllowed: false,
      reason: 'Walk-in bookings cannot be reviewed',
      code: 'REVIEW_NOT_ALLOWED',
    };
  }
  if (booking.status !== BookingStatus.COMPLETED) {
    return {
      isAllowed: false,
      reason: 'You can review a venue only after a completed game there',
      code: 'REVIEW_NOT_ALLOWED',
    };
  }
  if (booking.review !== null) {
    return {
      isAllowed: false,
      reason: 'You have already reviewed this booking',
      code: 'ALREADY_REVIEWED',
    };
  }
  return { isAllowed: true };
}
