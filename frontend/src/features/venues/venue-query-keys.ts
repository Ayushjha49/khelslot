// One place for cache keys. Invalidating MY_VENUES_KEY also refreshes every detail key below it,
// because TanStack Query matches keys by prefix.
export const MY_VENUES_KEY = ['my-venues'] as const;

export function myVenueKey(venueId: string) {
  return [...MY_VENUES_KEY, venueId] as const;
}
