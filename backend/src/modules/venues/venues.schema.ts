import { z } from 'zod';

import { env } from '../../config/env.js';
import { getCloudinaryConfig, getImageUrlPrefix } from '../../lib/cloudinary.js';
import { optionalQueryValue } from '../../lib/query-schemas.js';

import { VENUE_AMENITIES, VENUE_AREAS, VENUE_CITIES } from './venues.constants.js';

// The browser uploads straight to Cloudinary and then sends us the resulting URL. Never trust it:
// only URLs delivered from OUR Cloudinary account are accepted, so nobody can attach arbitrary
// (tracking, offensive, broken) images from elsewhere. The one other source: the demo photos the
// seed attaches, served by our own frontend, so a demo owner can still save their photo list.
const MAX_VENUE_IMAGES = 8;
const DEMO_PHOTOS_PATH = '/demo-venues/';

function isOurDemoPhoto(url: string): boolean {
  // `new URL` resolves `..`, so /demo-venues/../anything can't sneak out of the folder.
  const parsed = new URL(url);
  return parsed.origin === env.FRONTEND_URL && parsed.pathname.startsWith(DEMO_PHOTOS_PATH);
}

function isOurCloudinaryImage(url: string): boolean {
  const config = getCloudinaryConfig();
  return config !== null && url.startsWith(getImageUrlPrefix(config.cloudName));
}

const venueImageUrlSchema = z
  .url()
  .refine((url) => isOurCloudinaryImage(url) || isOurDemoPhoto(url), {
    message: 'must be an image uploaded to this site',
  });

export const venueIdParamsSchema = z.object({
  venueId: z.uuid('must be a valid venue id'),
});

const venueFieldsSchema = z.object({
  name: z.string().trim().min(3, 'must be at least 3 characters').max(80),
  description: z.string().trim().min(20, 'must be at least 20 characters').max(2000),
  area: z.enum(VENUE_AREAS),
  city: z.enum(VENUE_CITIES),
  address: z.string().trim().min(5, 'must be at least 5 characters').max(200),
  // Venues often list a landline (01-xxxxxxx in the valley) rather than a mobile.
  phone: z
    .string()
    .trim()
    .regex(/^(0\d{8}|9\d{9})$/, 'must be a 9-digit landline (01…) or a 10-digit mobile (9…)'),
  // Both or neither: a pin with only a latitude is meaningless (checked below).
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  // A Set removes duplicates, so ["Parking", "Parking"] is stored once.
  amenities: z.array(z.enum(VENUE_AMENITIES)).transform((amenities) => [...new Set(amenities)]),
  // The whole list, in display order (first = cover photo). Removing a photo = sending the list
  // without it. (The file stays in Cloudinary; cleaning up orphans is a later concern.)
  images: z
    .array(venueImageUrlSchema)
    .max(MAX_VENUE_IMAGES, `at most ${MAX_VENUE_IMAGES} photos`)
    .transform((images) => [...new Set(images)]),
});

// The two optional coordinates must come together (both set, or both null/missing).
function hasBothCoordinatesOrNeither(values: { lat?: number | null; lng?: number | null }) {
  return (values.lat == null) === (values.lng == null);
}
const coordinatesMessage = { message: 'lat and lng must be given together', path: ['lng'] };

// Owners never send `status`, `slug` or `ownerId`: the server sets those. Zod drops unknown keys,
// so a client sending `{ "status": "APPROVED" }` simply has it ignored.
export const createVenueSchema = venueFieldsSchema
  // The default lives here, not on the shared field: Zod 4 applies defaults even inside
  // .partial(), so a PATCH without `amenities` would silently wipe them.
  .extend({
    amenities: venueFieldsSchema.shape.amenities.default([]),
    images: venueFieldsSchema.shape.images.default([]),
  })
  .refine(hasBothCoordinatesOrNeither, coordinatesMessage);

// PATCH: every field optional, but at least one must be sent.
export const updateVenueSchema = venueFieldsSchema
  .partial()
  .refine((values) => Object.keys(values).length > 0, { message: 'send at least one field' })
  .refine(hasBothCoordinatesOrNeither, coordinatesMessage);

export type CreateVenueInput = z.infer<typeof createVenueSchema>;
export type UpdateVenueInput = z.infer<typeof updateVenueSchema>;

// ─── Public browsing ─────────────────────────────────────────────────────────

export const VENUE_SORTS = ['newest', 'price-asc', 'price-desc', 'name', 'rating'] as const;
export const DEFAULT_PAGE_SIZE = 12;
const MAX_PAGE_SIZE = 50;

// Prices are in paisa, like everywhere else in the API (docs/CONVENTIONS.md: money).
const pricePaisaQuerySchema = z.coerce.number().int().min(0, 'must be 0 or more');

export const listPublicVenuesQuerySchema = z
  .object({
    search: optionalQueryValue(z.string().trim().max(100)),
    area: optionalQueryValue(z.enum(VENUE_AREAS)),
    minPrice: optionalQueryValue(pricePaisaQuerySchema),
    maxPrice: optionalQueryValue(pricePaisaQuerySchema),
    sort: optionalQueryValue(z.enum(VENUE_SORTS)).transform((sort) => sort ?? 'newest'),
    page: optionalQueryValue(z.coerce.number().int().min(1, 'must be 1 or more')).transform(
      (page) => page ?? 1,
    ),
    limit: optionalQueryValue(
      z.coerce.number().int().min(1).max(MAX_PAGE_SIZE, `must be at most ${MAX_PAGE_SIZE}`),
    ).transform((limit) => limit ?? DEFAULT_PAGE_SIZE),
  })
  .refine(
    ({ minPrice, maxPrice }) =>
      minPrice === undefined || maxPrice === undefined || minPrice <= maxPrice,
    { message: 'must not be less than minPrice', path: ['maxPrice'] },
  );

export type ListPublicVenuesQuery = z.infer<typeof listPublicVenuesQuerySchema>;
export type VenueSort = (typeof VENUE_SORTS)[number];

export const venueSlugParamsSchema = z.object({
  slug: z
    .string()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'must be a venue slug like "kalanki-futsal"')
    .max(120),
});
