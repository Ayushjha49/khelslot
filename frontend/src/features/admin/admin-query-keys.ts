import type {
  AdminPaymentQuery,
  AdminReviewQuery,
  AdminUserQuery,
  AdminVenueQuery,
} from '../../api/admin-api';

// Everything admin-only lives under one prefix: any admin decision changes the stats and at least
// one list, so a mutation simply invalidates the whole prefix.
export const ADMIN_KEY = ['admin'] as const;

export const adminStatsKey = () => [...ADMIN_KEY, 'stats'] as const;
export const adminVenuesKey = (query: AdminVenueQuery) => [...ADMIN_KEY, 'venues', query] as const;
export const adminUsersKey = (query: AdminUserQuery) => [...ADMIN_KEY, 'users', query] as const;
export const adminReviewsKey = (query: AdminReviewQuery) =>
  [...ADMIN_KEY, 'reviews', query] as const;
export const adminPaymentsKey = (query: AdminPaymentQuery) =>
  [...ADMIN_KEY, 'payments', query] as const;
