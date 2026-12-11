import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { type AdminPaymentQuery, listAdminPayments } from '../api/admin-api';
import { adminPaymentsKey } from '../features/admin/admin-query-keys';

/** One page of payments for the admin, filtered. The previous page stays on screen while the next loads. */
export function useAdminPayments(query: AdminPaymentQuery) {
  return useQuery({
    queryKey: adminPaymentsKey(query),
    queryFn: () => listAdminPayments(query),
    placeholderData: keepPreviousData,
  });
}
