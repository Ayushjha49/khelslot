import { apiClient } from './api-client';
import type { ApiSuccess, CourtSlots } from './api-types';

/** Public: no login needed. `date` is a Kathmandu calendar date, "YYYY-MM-DD". */
export async function getCourtSlots(courtId: string, date: string): Promise<CourtSlots> {
  const response = await apiClient.get<ApiSuccess<CourtSlots>>(`/courts/${courtId}/slots`, {
    params: { date },
  });
  return response.data.data;
}
