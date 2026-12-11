// Under one prefix, so a new booking can refresh every slot view with one invalidate.
export const COURT_SLOTS_KEY = ['court-slots'] as const;

export function courtSlotsKey(courtId: string, date: string) {
  return [...COURT_SLOTS_KEY, courtId, date] as const;
}
