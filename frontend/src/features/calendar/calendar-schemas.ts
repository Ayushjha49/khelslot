import { z } from 'zod';

// Same rules as the backend's createWalkInSchema, so most mistakes are caught before a request.
export const walkInSchema = z.object({
  customerName: z.string().trim().min(2, 'At least 2 characters').max(80),
  customerPhone: z
    .string()
    .trim()
    .regex(/^(0\d{8}|9\d{9})$/, 'A 9-digit landline (01…) or a 10-digit mobile (9…)'),
});

export type WalkInFormValues = z.infer<typeof walkInSchema>;

export const blockSchema = z.object({
  endsAt: z.string().min(1, 'Pick an end time'),
  reason: z.string().trim().max(120, 'At most 120 characters'),
});

export type BlockFormValues = z.infer<typeof blockSchema>;
