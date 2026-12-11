import { describe, expect, it } from 'vitest';

import { BookingSource, BookingStatus } from '../../generated/prisma/client.js';
import { checkReviewEligibility } from './review-eligibility.js';

const completedOnline = {
  status: BookingStatus.COMPLETED,
  source: BookingSource.ONLINE,
  review: null,
};

describe('checkReviewEligibility', () => {
  it('allows a completed online booking without a review', () => {
    expect(checkReviewEligibility(completedOnline)).toEqual({ isAllowed: true });
  });

  it.each([
    BookingStatus.PENDING,
    BookingStatus.CONFIRMED,
    BookingStatus.NO_SHOW,
    BookingStatus.CANCELLED,
    BookingStatus.EXPIRED,
  ])('refuses a %s booking', (status) => {
    expect(checkReviewEligibility({ ...completedOnline, status })).toMatchObject({
      isAllowed: false,
      code: 'REVIEW_NOT_ALLOWED',
    });
  });

  it('refuses walk-ins and a second review', () => {
    expect(
      checkReviewEligibility({ ...completedOnline, source: BookingSource.WALK_IN }),
    ).toMatchObject({ code: 'REVIEW_NOT_ALLOWED' });
    expect(checkReviewEligibility({ ...completedOnline, review: { id: 'r1' } })).toMatchObject({
      code: 'ALREADY_REVIEWED',
    });
  });
});
