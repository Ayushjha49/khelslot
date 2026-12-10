// Copy of backend/src/modules/venues/venues.constants.ts: keep the two in sync.
// (The backend validates against its own copy; this one only fills the form's choices.)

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
