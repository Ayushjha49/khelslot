import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';

import { getVenueCalendar } from '../api/owner-bookings-api';
import { venueCalendarKey } from '../features/calendar/owner-query-keys';
import { useSlotUpdates } from './useSlotUpdates';

/**
 * The owner's calendar for `days` dates from `date`, kept live: any change on a court and date on
 * screen (a player's hold, a payment, an expiry) refetches it.
 */
export function useVenueCalendar(venueId: string, date: string, days: number) {
  const queryClient = useQueryClient();
  const queryKey = venueCalendarKey(venueId, date, days);
  const query = useQuery({
    queryKey,
    queryFn: () => getVenueCalendar(venueId, date, days),
    // Moving to the next day keeps the current grid on screen until the new one arrives.
    placeholderData: keepPreviousData,
  });

  const rooms =
    query.data?.courts.flatMap((court) =>
      query.data.dates.map((roomDate) => ({ courtId: court.id, date: roomDate })),
    ) ?? [];
  useSlotUpdates(rooms, () => void queryClient.invalidateQueries({ queryKey }));

  return query;
}
