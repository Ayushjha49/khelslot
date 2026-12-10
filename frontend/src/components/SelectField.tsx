import { type ComponentProps, useId } from 'react';

import { FIELD_CLASS, FIELD_ERROR_CLASS, FIELD_LABEL_CLASS } from './ui-classes';

type SelectFieldProps = ComponentProps<'select'> & {
  label: string;
  error?: string;
  options: readonly { value: string | number; label: string }[];
};

/** Labelled <select> with an error underneath. Works with React Hook Form's `register(...)`. */
export function SelectField({
  label,
  error,
  options,
  id,
  className,
  ...selectProps
}: SelectFieldProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const errorId = `${selectId}-error`;

  return (
    <div className={className}>
      <label htmlFor={selectId} className={FIELD_LABEL_CLASS}>
        {label}
      </label>
      <select
        id={selectId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={FIELD_CLASS}
        {...selectProps}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error && (
        <p id={errorId} className={FIELD_ERROR_CLASS}>
          {error}
        </p>
      )}
    </div>
  );
}
