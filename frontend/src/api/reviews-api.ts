import { apiClient } from './api-client';
import type { ApiSuccess, Review, VenueReviewList } from './api-types';

export type CreateReviewInput = { bookingId: string; rating: number; comment?: string };

/** Only for the player's own COMPLETED booking; the server answers 403 otherwise. */
export async function createReview(input: CreateReviewInput): Promise<Review> {
  const response = await apiClient.post<ApiSuccess<{ review: Review }>>('/reviews', input);
  return response.data.data.review;
}

export async function listVenueReviews(slug: string, page: number): Promise<VenueReviewList> {
  const response = await apiClient.get<ApiSuccess<VenueReviewList>>(
    `/venues/${encodeURIComponent(slug)}/reviews`,
    { params: { page } },
  );
  return response.data.data;
}

/** The owner's view: works whatever the venue's status (pending, inactive). */
export async function listMyVenueReviews(venueId: string, page: number): Promise<VenueReviewList> {
  const response = await apiClient.get<ApiSuccess<VenueReviewList>>(
    `/me/venues/${venueId}/reviews`,
    { params: { page } },
  );
  return response.data.data;
}

/** One public reply per review; sending again replaces it. */
export async function replyToReview(reviewId: string, reply: string): Promise<Review> {
  const response = await apiClient.put<ApiSuccess<{ review: Review }>>(
    `/reviews/${reviewId}/reply`,
    { reply },
  );
  return response.data.data.review;
}
