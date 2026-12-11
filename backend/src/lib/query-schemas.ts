import { z } from 'zod';

/**
 * Query strings are always text, and an emptied filter arrives as "" (e.g. `?area=`).
 * Treat "" as "not given" so clearing a filter in the UI never causes a 400.
 */
export function optionalQueryValue<T extends z.ZodType>(schema: T) {
  return z.preprocess((value) => (value === '' ? undefined : value), schema.optional());
}

/** `page` (from 1) and `limit` (1…maxLimit) query params, with defaults. */
export function paginationQuerySchema(defaultLimit: number, maxLimit: number) {
  return z.object({
    page: optionalQueryValue(z.coerce.number().int().min(1, 'must be 1 or more')).transform(
      (page) => page ?? 1,
    ),
    limit: optionalQueryValue(
      z.coerce.number().int().min(1).max(maxLimit, `must be at most ${maxLimit}`),
    ).transform((limit) => limit ?? defaultLimit),
  });
}

/** The `pagination` object every paginated response carries. */
export function toPagination(page: number, limit: number, total: number) {
  return { page, limit, total, totalPages: Math.ceil(total / limit) };
}
