import { z } from 'zod';

/** A block can't be longer than this: a closure for months is "deactivate the court" instead. */
export const MAX_BLOCK_DAYS = 31;
const MS_PER_DAY = 24 * 60 * 60_000;

const instantSchema = z.iso
  .datetime({ offset: true, message: 'must be an ISO date-time like 2026-12-14T12:15:00Z' })
  .transform((value) => new Date(value));

/** POST /api/courts/:courtId/blocks. Any interval works; it doesn't have to match the slot grid. */
export const createBlockSchema = z
  .object({
    startsAt: instantSchema,
    endsAt: instantSchema,
    // Shown to the owner only ("Maintenance", "School tournament"); players just see "Unavailable".
    reason: z
      .string()
      .trim()
      .max(120)
      .optional()
      .transform((reason) => reason || null),
  })
  .refine((block) => block.endsAt > block.startsAt, {
    message: 'must be after the start',
    path: ['endsAt'],
  })
  .refine(
    (block) => block.endsAt.getTime() - block.startsAt.getTime() <= MAX_BLOCK_DAYS * MS_PER_DAY,
    {
      message: `a block can be at most ${MAX_BLOCK_DAYS} days long`,
      path: ['endsAt'],
    },
  );

export type CreateBlockInput = z.infer<typeof createBlockSchema>;

export const courtIdForBlocksParamsSchema = z.object({
  courtId: z.uuid('must be a valid court id'),
});

export const blockIdParamsSchema = z.object({
  blockId: z.uuid('must be a valid block id'),
});
