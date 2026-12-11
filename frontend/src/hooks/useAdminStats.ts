import { useQuery } from '@tanstack/react-query';

import { getPlatformStats } from '../api/admin-api';
import { adminStatsKey } from '../features/admin/admin-query-keys';

export function useAdminStats() {
  return useQuery({ queryKey: adminStatsKey(), queryFn: getPlatformStats });
}
