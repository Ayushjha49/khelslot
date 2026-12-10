import { type ComponentProps, useId } from 'react';

import { FIELD_CLASS, FIELD_ERROR_CLASS, FIELD_LABEL_CLASS } from './ui-classes';

type TextFieldProps = ComponentProps<'input'> & {
  label: string;
  error?: string;
};

/**
 * Labelled input with an error message underneath. Spread React Hook Form's `register(...)` into
 * it: in React 19 `ref` is a normal prop, so RHF's ref reaches the <input> without forwardRef.
 */
export function TextField({ label, error, id, className, ...inputProps }: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;

  return (
    <div className={className}>
      <label htmlFor={inputId} className={FIELD_LABEL_CLASS}>
        {label}
      </label>
      <input
        id={inputId}
        // Screen readers announce the error when the field is focused.
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={FIELD_CLASS}
        {...inputProps}
      />
      {error && (
        <p id={errorId} className={FIELD_ERROR_CLASS}>
          {error}
        </p>
      )}
    </div>
  );
}
