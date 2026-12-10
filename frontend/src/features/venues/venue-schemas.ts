import { z } from 'zod';

import { VENUE_AMENITIES, VENUE_AREAS, VENUE_CITIES } from './venue-options';

// Mirrors backend/src/modules/venues/venues.schema.ts for instant feedback; the backend still decides.
export const venueFormSchema = z.object({
  name: z.string().trim().min(3, 'Name must be at least 3 characters').max(80),
  description: z
    .string()
    .trim()
    .min(20, 'Tell players a bit more (at least 20 characters)')
    .max(2000),
  area: z.enum(VENUE_AREAS, { error: 'Choose an area' }),
  city: z.enum(VENUE_CITIES, { error: 'Choose a city' }),
  address: z.string().trim().min(5, 'Address must be at least 5 characters').max(200),
  phone: z
    .string()
    .trim()
    .regex(/^(0\d{8}|9\d{9})$/, 'Enter a 9-digit landline (01…) or a 10-digit mobile (9…)'),
  amenities: z.array(z.enum(VENUE_AMENITIES)),
});

export type VenueFormValues = z.infer<typeof venueFormSchema>;
