import type { PublicVenueQuery } from '../../api/venues-api';
import { formatRupees } from '../../lib/money';
import { getBookableDates } from '../slots/slot-window';
import { VENUE_AREAS } from './venue-options';

/**
 * The venue list's filters live in the URL (?search=&area=&minPrice=&maxPrice=&sort=&page=&date=), not in
 * React state. So a refresh keeps them, the Back button undoes them, and a filtered list can be
 * shared as a link. The URL uses the API's own names and units (prices in paisa), so it maps 1:1.
 *
 * `date` is the one exception: it doesn't filter the list (the API has no date filter). It's the day
 * picked in the landing page's search, carried along so each venue card opens that day's slots.
 */

export const VENUES_PAGE_SIZE = 12;

// Copy of the backend's VENUE_SORTS (venues.schema.ts): keep the two in sync.
export const VENUE_SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
  { value: 'name', label: 'Name (A–Z)' },
  { value: 'rating', label: 'Top rated' },
] as const;

export type VenueSort = (typeof VENUE_SORT_OPTIONS)[number]['value'];
const DEFAULT_SORT: VenueSort = 'newest';

/** Hourly price steps for the min/max selects, in paisa. Typed numbers in a URL are rare; picks aren't. */
const PRICE_STEPS_PAISA = [100000, 120000, 140000, 160000, 180000, 200000];
export const PRICE_OPTIONS = PRICE_STEPS_PAISA.map((paisa) => ({
  value: String(paisa),
  label: formatRupees(paisa),
}));

export type VenueFilters = {
  search: string;
  area: string; // "" = any area
  minPrice: number | null;
  maxPrice: number | null;
  sort: VenueSort;
  page: number;
  date: string; // "" = none; a bookable Kathmandu date otherwise (passed on to venue pages)
};

function parsePositiveInt(value: string | null): number | null {
  if (value === null || !/^\d+$/.test(value)) return null;
  return Number(value);
}

/**
 * URL → filters. Anyone can type anything into a URL, so unknown values are dropped instead of
 * being sent to the API (which would answer 400 and show an error page for a harmless typo).
 */
export function parseVenueFilters(params: URLSearchParams): VenueFilters {
  const area = params.get('area') ?? '';
  const sort = params.get('sort');
  const page = parsePositiveInt(params.get('page'));
  let minPrice = parsePositiveInt(params.get('minPrice'));
  let maxPrice = parsePositiveInt(params.get('maxPrice'));
  if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
    [minPrice, maxPrice] = [maxPrice, minPrice];
  }

  return {
    search: params.get('search')?.trim() ?? '',
    area: (VENUE_AREAS as readonly string[]).includes(area) ? area : '',
    minPrice,
    maxPrice,
    sort: VENUE_SORT_OPTIONS.some((option) => option.value === sort)
      ? (sort as VenueSort)
      : DEFAULT_SORT,
    page: page !== null && page >= 1 ? page : 1,
    date: parseBookableDate(params.get('date')),
  };
}

/** A date the slot grid can show (today … +13), or "" for anything else (old links, typos). */
export function parseBookableDate(value: string | null): string {
  return value !== null && getBookableDates().includes(value) ? value : '';
}

/** Filters → URL. Defaults are left out, so the plain list is just "/venues". */
export function toSearchParams(filters: VenueFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.area) params.set('area', filters.area);
  if (filters.minPrice !== null) params.set('minPrice', String(filters.minPrice));
  if (filters.maxPrice !== null) params.set('maxPrice', String(filters.maxPrice));
  if (filters.sort !== DEFAULT_SORT) params.set('sort', filters.sort);
  if (filters.page > 1) params.set('page', String(filters.page));
  if (filters.date) params.set('date', filters.date);
  return params;
}

/** Filters → API query. */
export function toApiQuery(filters: VenueFilters): PublicVenueQuery {
  return {
    search: filters.search || undefined,
    area: filters.area || undefined,
    minPrice: filters.minPrice ?? undefined,
    maxPrice: filters.maxPrice ?? undefined,
    sort: filters.sort,
    page: filters.page,
    limit: VENUES_PAGE_SIZE,
  };
}

export function hasActiveFilters(filters: VenueFilters): boolean {
  return Boolean(
    filters.search || filters.area || filters.minPrice !== null || filters.maxPrice !== null,
  );
}
