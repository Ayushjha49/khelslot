import { useQuery } from '@tanstack/react-query';

import { getMyBookings } from '../api/bookings-api';
import { MY_BOOKINGS_KEY } from '../features/bookings/booking-query-keys';

/** The logged-in player's bookings, split into upcoming and past by the API. */
export function useMyBookings() {
  return useQuery({ queryKey: MY_BOOKINGS_KEY, queryFn: getMyBookings, staleTime: 10_000 });
}
