import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { getCourtSlots } from '../api/slots-api';
import { courtSlotsKey } from '../features/slots/slot-query-keys';

/** One court's slots on one Kathmandu date. */
export function useCourtSlots(courtId: string, date: string) {
  return useQuery({
    queryKey: courtSlotsKey(courtId, date),
    queryFn: () => getCourtSlots(courtId, date),
    // Availability changes as people book, so it goes stale faster than venue details. Live
    // updates (Socket.io) replace this guesswork in Stage 8.
    staleTime: 10_000,
    // Switching dates keeps the old grid (dimmed) instead of flashing a skeleton.
    placeholderData: keepPreviousData,
  });
}
