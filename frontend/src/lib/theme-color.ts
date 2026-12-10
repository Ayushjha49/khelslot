/**
 * Reads a colour token from src/index.css (`--color-<name>`) for code that needs a real colour
 * value instead of a class: chart libraries draw SVG with `fill="…"` attributes, which Tailwind
 * classes can't reach. The token stays the single source; nothing is copied as a hex here.
 */
export function readThemeColor(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`).trim();
}
