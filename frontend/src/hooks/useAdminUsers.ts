import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { type AdminUserQuery, listAdminUsers } from '../api/admin-api';
import { adminUsersKey } from '../features/admin/admin-query-keys';

/** One page of users for the admin, filtered. The previous page stays on screen while the next loads. */
export function useAdminUsers(query: AdminUserQuery) {
  return useQuery({
    queryKey: adminUsersKey(query),
    queryFn: () => listAdminUsers(query),
    placeholderData: keepPreviousData,
  });
}
