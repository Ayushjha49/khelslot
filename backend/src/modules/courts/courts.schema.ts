import { z } from 'zod';

import { CourtType } from '../../generated/prisma/client.js';
import { MINUTES_PER_DAY } from '../../lib/time.js';

// Times are on a 30-minute grid (06:00, 06:30, …): it's what the UI offers, and it keeps slot
// boundaries tidy. Prices between Rs. 100 and Rs. 20,000 per slot catch typos like an extra zero.
const TIME_STEP_MINUTES = 30;
const MIN_PRICE_PAISA = 100_00;
const MAX_PRICE_PAISA = 20_000_00;

export const courtIdParamsSchema = z.object({
  courtId: z.uuid('must be a valid court id'),
});

// For POST /api/venues/:venueId/courts (venueId comes from the parent router via mergeParams).
export const venueIdForCourtsParamsSchema = z.object({
  venueId: z.uuid('must be a valid venue id'),
});

const courtFieldsSchema = z.object({
  name: z.string().trim().min(1, 'is required').max(40),
  type: z.enum(CourtType),
  surface: z.string().trim().min(2, 'must be at least 2 characters').max(40),
  slotDurationMinutes: z
    .number()
    .int()
    .min(30)
    .max(180)
    .multipleOf(TIME_STEP_MINUTES, 'must be a multiple of 30'),
});

export const createCourtSchema = courtFieldsSchema.extend({
  slotDurationMinutes: courtFieldsSchema.shape.slotDurationMinutes.default(60),
});

// PATCH also handles deactivating a court (isActive: false); its bookings stay untouched.
export const updateCourtSchema = courtFieldsSchema
  .extend({ isActive: z.boolean() })
  .partial()
  .refine((values) => Object.keys(values).length > 0, { message: 'send at least one field' });

const minuteOfDaySchema = z
  .number()
  .int()
  .min(0)
  .max(MINUTES_PER_DAY)
  .multipleOf(TIME_STEP_MINUTES, 'must be on a 30-minute step');

const dayOfWeekSchema = z.number().int().min(0).max(6); // 0 = Sunday … 6 = Saturday

// Rules about ONE row live here (Zod). Rules that compare rows with each other (duplicates,
// overlaps, coverage) live in court-schedule.ts, where they can be unit-tested as a pure function.
const operatingHoursSchema = z
  .object({
    dayOfWeek: dayOfWeekSchema,
    openMinute: minuteOfDaySchema,
    closeMinute: minuteOfDaySchema,
  })
  .refine((hours) => hours.closeMinute > hours.openMinute, {
    message: 'closing time must be after opening time',
    path: ['closeMinute'],
  });

const pricingRuleSchema = z
  .object({
    dayOfWeek: dayOfWeekSchema.nullable(), // null = every open day
    startMinute: minuteOfDaySchema,
    endMinute: minuteOfDaySchema,
    pricePaisa: z.number().int().min(MIN_PRICE_PAISA).max(MAX_PRICE_PAISA),
  })
  .refine((rule) => rule.endMinute > rule.startMinute, {
    message: 'end time must be after start time',
    path: ['endMinute'],
  });

/** PUT /api/courts/:courtId/schedule replaces the court's whole week in one go. */
export const courtScheduleSchema = z.object({
  operatingHours: z.array(operatingHoursSchema).min(1, 'open on at least one day').max(7),
  pricingRules: z.array(pricingRuleSchema).min(1, 'add at least one price').max(50),
});

export type CreateCourtInput = z.infer<typeof createCourtSchema>;
export type UpdateCourtInput = z.infer<typeof updateCourtSchema>;
export type CourtScheduleInput = z.infer<typeof courtScheduleSchema>;
