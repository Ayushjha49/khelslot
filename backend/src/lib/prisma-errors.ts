import { Prisma } from '../generated/prisma/client.js';

/**
 * True when a write failed because a unique index already has that value (Prisma code P2002).
 * We let the database decide uniqueness instead of "check first, then write": two requests at the
 * same instant would both pass the check. Callers turn this into a clear 409.
 */
export function isUniqueConstraintError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}
