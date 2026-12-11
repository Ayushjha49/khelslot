import { z } from 'zod';

/**
 * A moderation reason. Same limits as the backend (admin.schema.ts): rejecting a venue needs
 * at least 10 characters, removing a review 5, both at most 500.
 */
export function reasonSchema(minLength: number) {
  return z.object({
    reason: z
      .string()
      .trim()
      .min(minLength, `At least ${minLength} characters`)
      .max(500, 'At most 500 characters'),
  });
}

export type ReasonFormValues = z.infer<ReturnType<typeof reasonSchema>>;
