import { type ComponentProps, useId } from 'react';

import { FIELD_CLASS, FIELD_ERROR_CLASS, FIELD_LABEL_CLASS } from './ui-classes';

type TextAreaFieldProps = ComponentProps<'textarea'> & {
  label: string;
  error?: string;
};

/** Labelled <textarea> with an error underneath. Works with React Hook Form's `register(...)`. */
export function TextAreaField({
  label,
  error,
  id,
  className,
  ...textareaProps
}: TextAreaFieldProps) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;
  const errorId = `${textareaId}-error`;

  return (
    <div className={className}>
      <label htmlFor={textareaId} className={FIELD_LABEL_CLASS}>
        {label}
      </label>
      <textarea
        id={textareaId}
        rows={4}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={FIELD_CLASS}
        {...textareaProps}
      />
      {error && (
        <p id={errorId} className={FIELD_ERROR_CLASS}>
          {error}
        </p>
      )}
    </div>
  );
}
