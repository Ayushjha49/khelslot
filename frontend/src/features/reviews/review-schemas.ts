import { z } from 'zod';

// Same limits as the backend's reviews.schema.ts, so most mistakes are caught before a request.
export const reviewSchema = z.object({
  rating: z.number({ error: 'Pick a rating' }).int().min(1, 'Pick a rating').max(5),
  comment: z.string().trim().max(1000, 'At most 1000 characters'),
});

export type ReviewFormValues = z.infer<typeof reviewSchema>;

export const replySchema = z.object({
  reply: z.string().trim().min(1, 'Write a reply').max(1000, 'At most 1000 characters'),
});

export type ReplyFormValues = z.infer<typeof replySchema>;
