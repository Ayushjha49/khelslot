// Public and owner review lists live under different prefixes, like venues: the owner's list
// includes hidden venues and must never fill the public cache.
export const PUBLIC_REVIEWS_KEY = ['public-reviews'] as const;
export const MY_VENUE_REVIEWS_KEY = ['my-venue-reviews'] as const;

export function publicVenueReviewsKey(slug: string, page: number) {
  return [...PUBLIC_REVIEWS_KEY, slug, page] as const;
}

export function myVenueReviewsKey(venueId: string, page: number) {
  return [...MY_VENUE_REVIEWS_KEY, venueId, page] as const;
}
