import { apiClient } from './api-client';
import type {
  AdminPayment,
  AdminReview,
  AdminUser,
  AdminVenue,
  ApiSuccess,
  Pagination,
  PaymentStatus,
  PlatformStats,
  Role,
  VenueStatus,
} from './api-types';

// Every admin endpoint. The backend refuses all of them (403) for anyone but an ADMIN.

type Page<K extends string, T> = Record<K, T[]> & { pagination: Pagination };

export async function getPlatformStats(): Promise<PlatformStats> {
  const response = await apiClient.get<ApiSuccess<{ stats: PlatformStats }>>('/admin/stats');
  return response.data.data.stats;
}

// ─── Venues ──────────────────────────────────────────────────────────────────

export type AdminVenueQuery = { status?: VenueStatus; search?: string; page: number };

export async function listAdminVenues(query: AdminVenueQuery) {
  const response = await apiClient.get<ApiSuccess<Page<'venues', AdminVenue>>>('/admin/venues', {
    params: query,
  });
  return response.data.data;
}

export async function approveVenue(venueId: string): Promise<AdminVenue> {
  const response = await apiClient.post<ApiSuccess<{ venue: AdminVenue }>>(
    `/admin/venues/${venueId}/approve`,
  );
  return response.data.data.venue;
}

export async function rejectVenue(venueId: string, reason: string): Promise<AdminVenue> {
  const response = await apiClient.post<ApiSuccess<{ venue: AdminVenue }>>(
    `/admin/venues/${venueId}/reject`,
    { reason },
  );
  return response.data.data.venue;
}

// ─── Users ───────────────────────────────────────────────────────────────────

export type AdminUserState = 'active' | 'deactivated';
export type AdminUserQuery = { role?: Role; state?: AdminUserState; search?: string; page: number };

export async function listAdminUsers(query: AdminUserQuery) {
  const response = await apiClient.get<ApiSuccess<Page<'users', AdminUser>>>('/admin/users', {
    params: query,
  });
  return response.data.data;
}

export async function setUserActive(userId: string, isActive: boolean): Promise<AdminUser> {
  const action = isActive ? 'reactivate' : 'deactivate';
  const response = await apiClient.post<ApiSuccess<{ user: AdminUser }>>(
    `/admin/users/${userId}/${action}`,
  );
  return response.data.data.user;
}

// ─── Reviews ─────────────────────────────────────────────────────────────────

export type AdminReviewState = 'visible' | 'removed' | 'all';
export type AdminReviewQuery = { state: AdminReviewState; sort: 'newest' | 'lowest'; page: number };

export async function listAdminReviews(query: AdminReviewQuery) {
  const response = await apiClient.get<ApiSuccess<Page<'reviews', AdminReview>>>('/admin/reviews', {
    params: query,
  });
  return response.data.data;
}

export async function removeReview(reviewId: string, reason: string): Promise<AdminReview> {
  const response = await apiClient.post<ApiSuccess<{ review: AdminReview }>>(
    `/admin/reviews/${reviewId}/remove`,
    { reason },
  );
  return response.data.data.review;
}

export async function restoreReview(reviewId: string): Promise<AdminReview> {
  const response = await apiClient.post<ApiSuccess<{ review: AdminReview }>>(
    `/admin/reviews/${reviewId}/restore`,
  );
  return response.data.data.review;
}

// ─── Refunds ─────────────────────────────────────────────────────────────────

export type AdminPaymentQuery = { status: PaymentStatus; page: number };

export async function listAdminPayments(query: AdminPaymentQuery) {
  const response = await apiClient.get<ApiSuccess<Page<'payments', AdminPayment>>>(
    '/admin/payments',
    { params: query },
  );
  return response.data.data;
}

export async function markPaymentRefunded(paymentId: string): Promise<AdminPayment> {
  const response = await apiClient.post<ApiSuccess<{ payment: AdminPayment }>>(
    `/admin/payments/${paymentId}/mark-refunded`,
  );
  return response.data.data.payment;
}
