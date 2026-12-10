import { Prisma } from '../generated/prisma/client.js';

/**
 * True when a write failed because a unique index already has that value (Prisma code P2002).
 * We let the database decide uniqueness instead of "check first, then write": two requests at the
 * same instant would both pass the check. Callers turn this into a clear 409.
 */
export function isUniqueConstraintError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/**
 * True when a write broke a Postgres EXCLUSION constraint (SQLSTATE 23P01) with the given name.
 * Prisma has no model for exclusion constraints, so it reports them as a generic driver error
 * (P2039) and keeps Postgres's own code and message inside `meta.driverAdapterError.cause`.
 * Checking the name too means an unrelated exclusion constraint is never mistaken for this one.
 */
export function isExclusionConstraintError(error: unknown, constraintName: string): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  const cause = (error.meta?.driverAdapterError as { cause?: unknown } | undefined)?.cause;
  if (typeof cause !== 'object' || cause === null) return false;
  const { originalCode, originalMessage } = cause as {
    originalCode?: unknown;
    originalMessage?: unknown;
  };
  return (
    originalCode === '23P01' &&
    typeof originalMessage === 'string' &&
    originalMessage.includes(`"${constraintName}"`)
  );
}
