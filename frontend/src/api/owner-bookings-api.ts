import { apiClient } from './api-client';
import type {
  ApiSuccess,
  CourtBlock,
  OwnerBooking,
  VenueCalendar,
  VenueDashboardStats,
} from './api-types';

// The venue owner's side of bookings: calendar, walk-ins, attendance, blocks and stats.

export async function getVenueCalendar(
  venueId: string,
  date: string,
  days: number,
): Promise<VenueCalendar> {
  const response = await apiClient.get<ApiSuccess<VenueCalendar>>(
    `/me/venues/${venueId}/calendar`,
    { params: { date, days } },
  );
  return response.data.data;
}

export async function getVenueDashboardStats(venueId: string): Promise<VenueDashboardStats> {
  const response = await apiClient.get<ApiSuccess<VenueDashboardStats>>(
    `/me/venues/${venueId}/stats`,
  );
  return response.data.data;
}

export type WalkInInput = { startsAt: string; customerName: string; customerPhone: string };

/** End time and price are worked out by the server from the court's schedule. */
export async function createWalkIn(courtId: string, input: WalkInInput): Promise<OwnerBooking> {
  const response = await apiClient.post<ApiSuccess<{ booking: OwnerBooking }>>(
    `/courts/${courtId}/walk-ins`,
    input,
  );
  return response.data.data.booking;
}

/** The owner's actions on one booking. `cancel` works on walk-ins only. */
export type OwnerBookingAction = 'complete' | 'no-show' | 'cancel';

export async function applyOwnerBookingAction(
  bookingId: string,
  action: OwnerBookingAction,
): Promise<OwnerBooking> {
  const response = await apiClient.post<ApiSuccess<{ booking: OwnerBooking }>>(
    `/bookings/${bookingId}/${action}`,
  );
  return response.data.data.booking;
}

export type BlockInput = { startsAt: string; endsAt: string; reason?: string };

export async function createBlock(courtId: string, input: BlockInput): Promise<CourtBlock> {
  const response = await apiClient.post<ApiSuccess<{ block: CourtBlock }>>(
    `/courts/${courtId}/blocks`,
    input,
  );
  return response.data.data.block;
}

export async function deleteBlock(blockId: string): Promise<void> {
  await apiClient.delete(`/blocks/${blockId}`);
}
