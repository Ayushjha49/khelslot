// Under one prefix: after any booking change, invalidating MY_BOOKINGS_KEY refreshes the list
// and every single-booking view (TanStack Query matches keys by prefix).
export const MY_BOOKINGS_KEY = ['my-bookings'] as const;

export function myBookingKey(bookingId: string) {
  return [...MY_BOOKINGS_KEY, bookingId] as const;
}
