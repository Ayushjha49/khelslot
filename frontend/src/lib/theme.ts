/**
 * The colour theme, kept outside React: it lives on <html data-theme="…"> (which the CSS tokens in
 * src/index.css read) and in localStorage (so it survives a reload). The inline script in
 * index.html applies the saved choice before the first paint; without it the page would flash
 * light for a moment on every load in dark mode.
 *
 * No saved choice yet = follow the operating system's setting (`prefers-color-scheme`).
 */
export type Theme = 'light' | 'dark';

/** Same key as the script in index.html. */
const STORAGE_KEY = 'khelslot-theme';

const listeners = new Set<() => void>();

export function getTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

export function setTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Private mode or storage disabled: the theme still applies, it just isn't remembered.
  }
  listeners.forEach((listener) => listener());
}

/** For useSyncExternalStore: lets components re-render when the theme changes. */
export function subscribeToTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
