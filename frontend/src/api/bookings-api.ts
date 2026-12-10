import { apiClient } from './api-client';
import type { ApiSuccess, Booking, MyBookings } from './api-types';

/**
 * Holds a slot for 10 minutes. Only the court and the slot's start are sent: the server works out
 * the end time and the price itself, so they can't be tampered with here.
 */
export async function createBooking(courtId: string, startsAt: string): Promise<Booking> {
  const response = await apiClient.post<ApiSuccess<{ booking: Booking }>>('/bookings', {
    courtId,
    startsAt,
  });
  return response.data.data.booking;
}

export async function getBooking(bookingId: string): Promise<Booking> {
  const response = await apiClient.get<ApiSuccess<{ booking: Booking }>>(`/bookings/${bookingId}`);
  return response.data.data.booking;
}

export async function cancelBooking(bookingId: string): Promise<Booking> {
  const response = await apiClient.post<ApiSuccess<{ booking: Booking }>>(
    `/bookings/${bookingId}/cancel`,
  );
  return response.data.data.booking;
}

export async function getMyBookings(): Promise<MyBookings> {
  const response = await apiClient.get<ApiSuccess<MyBookings>>('/me/bookings');
  return response.data.data;
}
