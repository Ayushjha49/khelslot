// Fixed choices instead of free text: public search filters by area, and free text would give us
// "Baneshwor", "baneshwor " and "New Baneshwor" as three different areas.
// Stored as plain strings (not Prisma enums) so adding an area needs no migration.
// The frontend has a copy in frontend/src/features/venues/venue-options.ts: keep them in sync.

export const VENUE_AREAS = [
  'Baneshwor',
  'Bhaktapur',
  'Budhanilkantha',
  'Chabahil',
  'Kalanki',
  'Kirtipur',
  'Koteshwor',
  'Lalitpur',
  'Maharajgunj',
  'Thamel',
] as const;

export const VENUE_CITIES = ['Kathmandu', 'Lalitpur', 'Bhaktapur'] as const;

export const VENUE_AMENITIES = [
  'Parking',
  'Changing room',
  'Shower',
  'Drinking water',
  'Floodlights',
  'Cafeteria',
  'Indoor',
] as const;
