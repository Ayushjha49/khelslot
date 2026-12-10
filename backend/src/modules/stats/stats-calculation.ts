import { addDays, getDayOfWeek } from '../../lib/time.js';

/**
 * The arithmetic behind the owner's stats. Pure (the SQL rows and the schedule come in as
 * parameters), so the edge cases are unit-tested without a database.
 */

export type DailyRow = {
  date: string;
  bookings: number;
  revenuePaisa: number;
  bookedMinutes: number;
};
export type HourlyRow = { hour: number; bookings: number };

/** `count` consecutive dates ending at `lastDate`, oldest first. */
export function getTrailingDates(lastDate: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => addDays(lastDate, index - count + 1));
}

/**
 * One row per date, in order, with zeros for days that had no bookings: SQL's GROUP BY only
 * returns days that HAVE rows, and a chart with missing days would silently join the gaps.
 */
export function fillDailySeries(dates: string[], rows: DailyRow[]): DailyRow[] {
  const byDate = new Map(rows.map((row) => [row.date, row]));
  return dates.map(
    (date) => byDate.get(date) ?? { date, bookings: 0, revenuePaisa: 0, bookedMinutes: 0 },
  );
}

/** All 24 hours of the day, 0–23, with zeros where nothing was booked. */
export function fillHourlySeries(rows: HourlyRow[]): HourlyRow[] {
  const byHour = new Map(rows.map((row) => [row.hour, row.bookings]));
  return Array.from({ length: 24 }, (_, hour) => ({ hour, bookings: byHour.get(hour) ?? 0 }));
}

/** The `count` hours with the most bookings, busiest first; ties go to the earlier hour. */
export function pickBusiestHours(hourly: HourlyRow[], count: number): HourlyRow[] {
  return hourly
    .filter((row) => row.bookings > 0)
    .sort((a, b) => b.bookings - a.bookings || a.hour - b.hour)
    .slice(0, count);
}

/** Adds up a stretch of the daily series. */
export function sumDays(days: DailyRow[]): { bookings: number; revenuePaisa: number } {
  return days.reduce(
    (total, day) => ({
      bookings: total.bookings + day.bookings,
      revenuePaisa: total.revenuePaisa + day.revenuePaisa,
    }),
    { bookings: 0, revenuePaisa: 0 },
  );
}

type CourtHours = {
  operatingHours: { dayOfWeek: number; openMinute: number; closeMinute: number }[];
};

/**
 * How many minutes the courts were open on these dates, by their CURRENT weekly hours. An
 * approximation: if the owner changed the hours last week, older days are counted with the new
 * ones. Storing every past schedule would be exact, but far more machinery for a percentage.
 */
export function sumOpenMinutes(courts: CourtHours[], dates: string[]): number {
  let total = 0;
  for (const date of dates) {
    const dayOfWeek = getDayOfWeek(date);
    for (const court of courts) {
      const hours = court.operatingHours.find((row) => row.dayOfWeek === dayOfWeek);
      if (hours) total += hours.closeMinute - hours.openMinute;
    }
  }
  return total;
}

/** Booked share of open time, in percent with one decimal. 0 when nothing was open. */
export function toOccupancyPercent(bookedMinutes: number, openMinutes: number): number {
  if (openMinutes <= 0) return 0;
  return Math.round((bookedMinutes / openMinutes) * 1000) / 10;
}
