import { useQuery } from '@tanstack/react-query';

import { getBooking } from '../api/bookings-api';
import { myBookingKey } from '../features/bookings/booking-query-keys';

/** One of the player's bookings. */
export function useBooking(bookingId: string) {
  return useQuery({ queryKey: myBookingKey(bookingId), queryFn: () => getBooking(bookingId) });
}
