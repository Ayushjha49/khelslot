import { AppError } from '../../lib/app-error.js';
import { prisma } from '../../lib/prisma.js';
import { emitSlotsUpdatedBetween } from '../../lib/socket.js';
import { getKathmanduDate } from '../../lib/time.js';
import { countLiveBookings, expireLapsedHolds, lockCourt } from '../bookings/slot-guards.js';
import { getOwnedCourtOrThrow } from '../courts/courts.service.js';
import { assertDateInWindow, OWNER_SCHEDULING_WINDOW_DAYS } from '../slots/slots.service.js';
import type { CreateBlockInput } from './blocks.schema.js';

const blockSelect = {
  id: true,
  courtId: true,
  startsAt: true,
  endsAt: true,
  reason: true,
} as const;

/** Ownership for blocks: walk up block → court → venue. 404 if missing, 403 if someone else's. */
export async function getOwnedBlockOrThrow(blockId: string, ownerId: string) {
  const block = await prisma.block.findUnique({
    where: { id: blockId },
    include: { court: { select: { venue: { select: { ownerId: true } } } } },
  });
  if (!block) {
    throw new AppError(404, 'Block not found', 'NOT_FOUND');
  }
  if (block.court.venue.ownerId !== ownerId) {
    throw new AppError(403, 'You can only manage blocks of your own venues', 'FORBIDDEN');
  }
  return block;
}

/**
 * Closes part of a court's timeline (maintenance, a private event). Refused if a live booking
 * (a running hold or a confirmed booking) is inside it: those players were promised the slot, so
 * the owner must deal with them first rather than have the block silently override them.
 *
 * Blocks have no exclusion constraint of their own (they'd need one against a different table),
 * so the court lock is what makes "check, then insert" safe here: a player's hold on this court
 * takes the same lock and re-checks blocks inside it (slot-guards.ts).
 */
export async function createBlock(
  courtId: string,
  ownerId: string,
  input: CreateBlockInput,
  now = new Date(),
) {
  await getOwnedCourtOrThrow(courtId, ownerId);
  if (input.startsAt <= now) {
    throw new AppError(400, 'A block must start in the future', 'BLOCK_IN_PAST');
  }
  // The block's last instant must fall inside the owner's planning window.
  assertDateInWindow(
    getKathmanduDate(new Date(input.endsAt.getTime() - 1)),
    OWNER_SCHEDULING_WINDOW_DAYS,
    now,
  );

  const block = await prisma.$transaction(async (tx) => {
    await lockCourt(tx, courtId);

    const overlapping = { startsAt: { lt: input.endsAt }, endsAt: { gt: input.startsAt } };
    const blockCount = await tx.block.count({ where: { courtId, ...overlapping } });
    if (blockCount > 0) {
      throw new AppError(409, 'This overlaps another block on this court', 'BLOCK_OVERLAP');
    }

    await expireLapsedHolds(tx, courtId, input, now);
    const bookingCount = await countLiveBookings(tx, courtId, input, now);
    if (bookingCount > 0) {
      throw new AppError(
        409,
        `${bookingCount} booking(s) fall inside this period. Move or cancel them first.`,
        'BLOCK_HAS_BOOKINGS',
      );
    }

    return tx.block.create({ data: { ...input, courtId }, select: blockSelect });
  });
  emitSlotsUpdatedBetween(courtId, block.startsAt, block.endsAt);
  return block;
}

/** Removes a block; its slots become bookable again (if they're still ahead). */
export async function deleteBlock(blockId: string, ownerId: string): Promise<void> {
  const block = await getOwnedBlockOrThrow(blockId, ownerId);
  await prisma.block.delete({ where: { id: blockId } });
  emitSlotsUpdatedBetween(block.courtId, block.startsAt, block.endsAt);
}
