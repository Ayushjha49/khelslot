/** 18 → "6 PM", 0 → "12 AM". For chart axes and the busiest-hours list (Kathmandu hours). */
export function formatHourOfDay(hour: number): string {
  const suffix = hour < 12 ? 'AM' : 'PM';
  const twelveHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelveHour} ${suffix}`;
}
