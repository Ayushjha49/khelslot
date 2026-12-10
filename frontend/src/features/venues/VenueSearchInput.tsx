import { useState } from 'react';

import { useDebouncedCallback } from '../../hooks/useDebouncedCallback';

const SEARCH_DEBOUNCE_MS = 300;

type VenueSearchInputProps = {
  /** The search currently in the URL. */
  value: string;
  /** Called once typing pauses, with the trimmed text. */
  onSearch: (search: string) => void;
};

/**
 * Search box that updates the URL (and so the API request) only when typing pauses.
 * It keeps its own text while you type; when the URL changes from outside (Back button,
 * "Clear filters"), it adopts the new value.
 */
export function VenueSearchInput({ value, onSearch }: VenueSearchInputProps) {
  const [text, setText] = useState(value);
  const [lastValue, setLastValue] = useState(value);
  // React's documented way to reset state when a prop changes: compare during render.
  if (value !== lastValue) {
    setLastValue(value);
    setText(value);
  }

  const debouncedSearch = useDebouncedCallback((search: string) => {
    if (search !== value) onSearch(search);
  }, SEARCH_DEBOUNCE_MS);

  return (
    <div>
      <label htmlFor="venue-search" className="mb-1 block text-sm font-medium text-slate-700">
        Search
      </label>
      <input
        id="venue-search"
        type="search"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          debouncedSearch(event.target.value.trim());
        }}
        placeholder="Venue name, area or street"
        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/30 focus:outline-none"
      />
    </div>
  );
}
