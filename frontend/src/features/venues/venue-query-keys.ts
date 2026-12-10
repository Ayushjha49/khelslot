import type { PublicVenueQuery } from '../../api/venues-api';

// One place for cache keys. Invalidating MY_VENUES_KEY also refreshes every detail key below it,
// because TanStack Query matches keys by prefix.
export const MY_VENUES_KEY = ['my-venues'] as const;

export function myVenueKey(venueId: string) {
  return [...MY_VENUES_KEY, venueId] as const;
}

// Public data lives under its own prefix: an owner's private view and the public view of the same
// venue are different shapes and must never overwrite each other in the cache.
export const PUBLIC_VENUES_KEY = ['public-venues'] as const;

/** Every filter combination is its own cache entry, so "Back" to a previous page is instant. */
export function publicVenueListKey(query: PublicVenueQuery) {
  return [...PUBLIC_VENUES_KEY, 'list', query] as const;
}

export function publicVenueKey(slug: string) {
  return [...PUBLIC_VENUES_KEY, 'detail', slug] as const;
}
