import { useState } from 'react';

import { FIELD_CLASS } from '../../components/ui-classes';
import { useDebouncedCallback } from '../../hooks/useDebouncedCallback';

type AdminSearchInputProps = {
  label: string;
  placeholder: string;
  initialValue: string;
  onSearch: (search: string | undefined) => void;
};

/** Search as you type, one request when typing pauses (300 ms). */
export function AdminSearchInput({
  label,
  placeholder,
  initialValue,
  onSearch,
}: AdminSearchInputProps) {
  const [text, setText] = useState(initialValue);
  const debouncedSearch = useDebouncedCallback(
    (value: string) => onSearch(value.trim() || undefined),
    300,
  );

  return (
    <input
      type="search"
      aria-label={label}
      placeholder={placeholder}
      value={text}
      onChange={(event) => {
        setText(event.target.value);
        debouncedSearch(event.target.value);
      }}
      className={`${FIELD_CLASS} sm:max-w-xs`}
    />
  );
}
