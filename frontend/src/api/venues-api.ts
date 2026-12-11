import { apiClient } from './api-client';
import type {
  ApiSuccess,
  MyVenueSummary,
  PublicVenueDetail,
  PublicVenueList,
  Venue,
  VenueWithCourts,
} from './api-types';

/** What an owner can set. status, slug and ownerId are always decided by the server. */
export type VenueInput = {
  name: string;
  description: string;
  area: string;
  city: string;
  address: string;
  phone: string;
  amenities: string[];
  lat?: number | null;
  lng?: number | null;
  images?: string[];
};

export async function listMyVenues(): Promise<MyVenueSummary[]> {
  const response = await apiClient.get<ApiSuccess<{ venues: MyVenueSummary[] }>>('/me/venues');
  return response.data.data.venues;
}

export async function getMyVenue(venueId: string): Promise<VenueWithCourts> {
  const response = await apiClient.get<ApiSuccess<{ venue: VenueWithCourts }>>(
    `/me/venues/${venueId}`,
  );
  return response.data.data.venue;
}

export async function createVenue(input: VenueInput): Promise<Venue> {
  const response = await apiClient.post<ApiSuccess<{ venue: Venue }>>('/venues', input);
  return response.data.data.venue;
}

export async function updateVenue(venueId: string, input: Partial<VenueInput>): Promise<Venue> {
  const response = await apiClient.patch<ApiSuccess<{ venue: Venue }>>(`/venues/${venueId}`, input);
  return response.data.data.venue;
}

export async function setVenueActive(venueId: string, isActive: boolean): Promise<Venue> {
  const action = isActive ? 'reactivate' : 'deactivate';
  const response = await apiClient.post<ApiSuccess<{ venue: Venue }>>(
    `/venues/${venueId}/${action}`,
  );
  return response.data.data.venue;
}

/** A rejected venue goes back into the admin's approval queue. */
export async function resubmitVenue(venueId: string): Promise<Venue> {
  const response = await apiClient.post<ApiSuccess<{ venue: Venue }>>(
    `/venues/${venueId}/resubmit`,
  );
  return response.data.data.venue;
}

export async function deleteVenue(venueId: string): Promise<void> {
  await apiClient.delete(`/venues/${venueId}`);
}

// ─── Public browsing (no login) ──────────────────────────────────────────────

/** Filters exactly as the API takes them (prices in paisa). Missing = no filter. */
export type PublicVenueQuery = {
  search?: string;
  area?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: string;
  page?: number;
  limit?: number;
};

export async function listPublicVenues(query: PublicVenueQuery): Promise<PublicVenueList> {
  // axios turns `params` into the query string and leaves out undefined values.
  const response = await apiClient.get<ApiSuccess<PublicVenueList>>('/venues', { params: query });
  return response.data.data;
}

export async function getPublicVenue(slug: string): Promise<PublicVenueDetail> {
  const response = await apiClient.get<ApiSuccess<{ venue: PublicVenueDetail }>>(
    `/venues/${encodeURIComponent(slug)}`,
  );
  return response.data.data.venue;
}
