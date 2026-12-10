// Cache keys for the owner's dashboard data. After any owner action (walk-in, block, attendance)
// both prefixes are invalidated: the calendar shows the change, the stats may count it.
export const VENUE_CALENDAR_KEY = ['venue-calendar'] as const;
export const VENUE_STATS_KEY = ['venue-stats'] as const;

export function venueCalendarKey(venueId: string, date: string, days: number) {
  return [...VENUE_CALENDAR_KEY, venueId, date, days] as const;
}

export function venueStatsKey(venueId: string) {
  return [...VENUE_STATS_KEY, venueId] as const;
}
