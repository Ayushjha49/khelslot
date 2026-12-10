import { z } from 'zod';

// <select> values are strings; they're converted to numbers when the form is submitted.

export const COURT_TYPE_OPTIONS = [
  { value: 'FIVE_A_SIDE', label: '5-a-side' },
  { value: 'SEVEN_A_SIDE', label: '7-a-side' },
] as const;

export const SLOT_DURATION_OPTIONS = [
  { value: '60', label: '60 minutes' },
  { value: '90', label: '90 minutes' },
  { value: '120', label: '120 minutes' },
] as const;

export const courtFormSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(40),
  type: z.enum(['FIVE_A_SIDE', 'SEVEN_A_SIDE']),
  surface: z.string().trim().min(2, 'Surface must be at least 2 characters').max(40),
  slotDurationMinutes: z.enum(['60', '90', '120']),
});

export type CourtFormValues = z.infer<typeof courtFormSchema>;

/**
 * The schedule form checks only the shape (a price in rupees, at least one price row).
 * The rules that compare rows (gaps, overlaps, slot grid) are the server's job: it returns
 * readable messages like "Monday: no price for 17:00–21:00", shown as a list.
 */
export const scheduleFormSchema = z.object({
  // Always 7 entries; the index is the day of the week (0 = Sunday).
  days: z.array(z.object({ isOpen: z.boolean(), openMinute: z.string(), closeMinute: z.string() })),
  prices: z
    .array(
      z.object({
        day: z.string(), // "all" or "0"…"6"
        startMinute: z.string(),
        endMinute: z.string(),
        priceRupees: z
          .string()
          .trim()
          .regex(/^\d+(\.\d{1,2})?$/, 'Enter a price in rupees, e.g. 1500'),
      }),
    )
    .min(1, 'Add at least one price'),
});

export type ScheduleFormValues = z.infer<typeof scheduleFormSchema>;
