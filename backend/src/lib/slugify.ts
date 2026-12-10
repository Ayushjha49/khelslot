/**
 * Turns a name into the URL-friendly part of a link:
 *   "Baneshwor Futsal Arena"      → "baneshwor-futsal-arena"
 *   "  Kalanki Kick-Off Futsal!! " → "kalanki-kick-off-futsal"
 *
 * Returns "" when nothing usable is left (e.g. a name written only in Devanagari);
 * the caller decides the fallback. Uniqueness is NOT handled here (see venues.service.ts).
 */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
