import { apiClient } from './api-client';
import type { ApiSuccess, Court, CourtType, OperatingHours, PricingRule } from './api-types';

export type CourtInput = {
  name: string;
  type: CourtType;
  surface: string;
  slotDurationMinutes: number;
};

/** The whole week, as PUT /api/courts/:courtId/schedule expects it (it replaces what's stored). */
export type CourtScheduleInput = {
  operatingHours: Omit<OperatingHours, 'id' | 'courtId'>[];
  pricingRules: Omit<PricingRule, 'id' | 'courtId'>[];
};

export async function createCourt(venueId: string, input: CourtInput): Promise<Court> {
  const response = await apiClient.post<ApiSuccess<{ court: Court }>>(
    `/venues/${venueId}/courts`,
    input,
  );
  return response.data.data.court;
}

export async function updateCourt(
  courtId: string,
  input: Partial<CourtInput> & { isActive?: boolean },
): Promise<Court> {
  const response = await apiClient.patch<ApiSuccess<{ court: Court }>>(`/courts/${courtId}`, input);
  return response.data.data.court;
}

export async function deleteCourt(courtId: string): Promise<void> {
  await apiClient.delete(`/courts/${courtId}`);
}

export async function replaceCourtSchedule(
  courtId: string,
  schedule: CourtScheduleInput,
): Promise<Court> {
  const response = await apiClient.put<ApiSuccess<{ court: Court }>>(
    `/courts/${courtId}/schedule`,
    schedule,
  );
  return response.data.data.court;
}
