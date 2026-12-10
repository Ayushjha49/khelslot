import type { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { prisma } from '../../lib/prisma.js';
import { isUniqueConstraintError } from '../../lib/prisma-errors.js';
import { getOwnedVenueOrThrow } from '../venues/venues.service.js';
import { validateCourtSchedule } from './court-schedule.js';
import type { CourtScheduleInput, CreateCourtInput, UpdateCourtInput } from './courts.schema.js';

// Every court response includes its week, ordered the way the owner reads it.
const courtWithScheduleInclude = {
  operatingHours: { orderBy: { dayOfWeek: 'asc' } },
  pricingRules: { orderBy: [{ dayOfWeek: 'asc' }, { startMinute: 'asc' }] },
} satisfies Prisma.CourtInclude;

const courtNameTakenError = () =>
  new AppError(409, 'This venue already has a court with that name', 'COURT_NAME_TAKEN');

/**
 * Ownership for courts: a court has no owner of its own, so we walk up to its venue.
 * Same contract as getOwnedVenueOrThrow: 404 if missing, 403 if someone else's.
 */
export async function getOwnedCourtOrThrow(courtId: string, ownerId: string) {
  const court = await prisma.court.findUnique({
    where: { id: courtId },
    include: { venue: { select: { ownerId: true } } },
  });
  if (!court) {
    throw new AppError(404, 'Court not found', 'NOT_FOUND');
  }
  if (court.venue.ownerId !== ownerId) {
    throw new AppError(403, 'You can only manage courts of your own venues', 'FORBIDDEN');
  }
  return court;
}

export async function createCourt(venueId: string, ownerId: string, input: CreateCourtInput) {
  await getOwnedVenueOrThrow(venueId, ownerId);
  try {
    return await prisma.court.create({
      data: { ...input, venueId },
      include: courtWithScheduleInclude,
    });
  } catch (error) {
    // @@unique([venueId, name]) in the schema: no two "Court A"s in one venue.
    if (isUniqueConstraintError(error)) throw courtNameTakenError();
    throw error;
  }
}

export async function updateCourt(courtId: string, ownerId: string, input: UpdateCourtInput) {
  await getOwnedCourtOrThrow(courtId, ownerId);

  // A longer slot can make the saved week invalid (e.g. a 90-minute slot on a day open 60 minutes).
  if (input.slotDurationMinutes !== undefined) {
    const current = await getStoredSchedule(courtId);
    if (current.operatingHours.length > 0) {
      throwIfInvalidSchedule(current, input.slotDurationMinutes);
    }
  }

  try {
    return await prisma.court.update({
      where: { id: courtId },
      data: input,
      include: courtWithScheduleInclude,
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) throw courtNameTakenError();
    throw error;
  }
}

export async function deleteCourt(courtId: string, ownerId: string): Promise<void> {
  await getOwnedCourtOrThrow(courtId, ownerId);

  const bookingCount = await prisma.booking.count({ where: { courtId } });
  if (bookingCount > 0) {
    throw new AppError(
      409,
      'This court has bookings, so it cannot be deleted. Deactivate it instead.',
      'COURT_HAS_BOOKINGS',
    );
  }
  // Its hours and pricing rules go with it (onDelete: Cascade).
  await prisma.court.delete({ where: { id: courtId } });
}

/**
 * PUT semantics: the sent week REPLACES the stored one entirely. Delete + insert inside one
 * transaction, so nobody (e.g. the slot engine) ever sees a half-written week, and a failure
 * leaves the old schedule exactly as it was.
 */
export async function replaceCourtSchedule(
  courtId: string,
  ownerId: string,
  schedule: CourtScheduleInput,
) {
  const court = await getOwnedCourtOrThrow(courtId, ownerId);
  throwIfInvalidSchedule(schedule, court.slotDurationMinutes);

  return prisma.$transaction(async (tx) => {
    await tx.operatingHours.deleteMany({ where: { courtId } });
    await tx.pricingRule.deleteMany({ where: { courtId } });
    await tx.operatingHours.createMany({
      data: schedule.operatingHours.map((hours) => ({ ...hours, courtId })),
    });
    await tx.pricingRule.createMany({
      data: schedule.pricingRules.map((rule) => ({ ...rule, courtId })),
    });
    return tx.court.findUniqueOrThrow({
      where: { id: courtId },
      include: courtWithScheduleInclude,
    });
  });
}

function throwIfInvalidSchedule(schedule: CourtScheduleInput, slotDurationMinutes: number): void {
  const errors = validateCourtSchedule(schedule, slotDurationMinutes);
  if (errors.length > 0) {
    throw new AppError(400, errors.join('; '), 'INVALID_SCHEDULE');
  }
}

async function getStoredSchedule(courtId: string): Promise<CourtScheduleInput> {
  const [operatingHours, pricingRules] = await Promise.all([
    prisma.operatingHours.findMany({
      where: { courtId },
      select: { dayOfWeek: true, openMinute: true, closeMinute: true },
    }),
    prisma.pricingRule.findMany({
      where: { courtId },
      select: { dayOfWeek: true, startMinute: true, endMinute: true, pricePaisa: true },
    }),
  ]);
  return { operatingHours, pricingRules };
}
