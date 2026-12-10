import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { getCourtSlots } from '../api/slots-api';
import { courtSlotsKey } from '../features/slots/slot-query-keys';

/** One court's slots on one Kathmandu date. */
export function useCourtSlots(courtId: string, date: string) {
  return useQuery({
    queryKey: courtSlotsKey(courtId, date),
    queryFn: () => getCourtSlots(courtId, date),
    // useLiveCourtSlots refetches the moment the server announces a change; this short staleTime
    // is only the fallback for when the live connection is down.
    staleTime: 10_000,
    // Switching dates keeps the old grid (dimmed) instead of flashing a skeleton.
    placeholderData: keepPreviousData,
  });
}
