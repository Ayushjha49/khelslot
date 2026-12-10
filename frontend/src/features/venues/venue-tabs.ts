// The parts of a venue an owner sets up, in setup order. Also the tabs of the manage page.
export const VENUE_TABS = [
  { id: 'details', label: 'Details' },
  { id: 'photos', label: 'Photos' },
  { id: 'courts', label: 'Courts, hours & prices' },
] as const;

export type VenueTab = (typeof VENUE_TABS)[number]['id'];

export function isVenueTab(value: string | null): value is VenueTab {
  return VENUE_TABS.some((tab) => tab.id === value);
}
