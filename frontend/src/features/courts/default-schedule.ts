// Starting values for a court that has no schedule yet. They must already pass the backend's rules
// (whole number of slots, every open minute priced once), so a new owner never starts with errors.

const PREFERRED_OPEN_MINUTE = 6 * 60; // 06:00
const LATEST_CLOSE_MINUTE = 22 * 60; // 22:00
export const DEFAULT_PRICE_RUPEES = '1200';

/**
 * Opens at 06:00 and closes at the last slot end that is not after 22:00:
 *   60-minute slots → 06:00–22:00 (16 slots)
 *   90-minute slots → 06:00–21:00 (10 slots; 22:00 would be 10⅔ slots)
 *   120-minute slots → 06:00–22:00 (8 slots)
 */
export function getDefaultDayHours(slotDurationMinutes: number) {
  const slotCount = Math.floor((LATEST_CLOSE_MINUTE - PREFERRED_OPEN_MINUTE) / slotDurationMinutes);
  return {
    openMinute: PREFERRED_OPEN_MINUTE,
    closeMinute: PREFERRED_OPEN_MINUTE + slotCount * slotDurationMinutes,
  };
}
