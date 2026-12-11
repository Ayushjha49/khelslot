import { useId } from 'react';

import { FIELD_ERROR_CLASS, FIELD_LABEL_CLASS } from '../../components/ui-classes';

const STARS = [1, 2, 3, 4, 5];
const STAR_LABELS = ['Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

type StarRatingInputProps = {
  value: number | undefined;
  onChange: (rating: number) => void;
  error?: string;
};

/**
 * Five stars as a radio group: real radio inputs (visually hidden) give keyboard arrows, focus and
 * screen-reader support for free; the stars are only their labels.
 */
export function StarRatingInput({ value, onChange, error }: StarRatingInputProps) {
  const name = useId();
  const errorId = `${name}-error`;

  return (
    <fieldset aria-describedby={error ? errorId : undefined}>
      <legend className={FIELD_LABEL_CLASS}>Your rating</legend>
      <div className="flex items-center gap-1">
        {STARS.map((star) => (
          <label key={star} className="cursor-pointer text-3xl leading-none">
            <input
              type="radio"
              name={name}
              value={star}
              checked={value === star}
              onChange={() => onChange(star)}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className={`rounded peer-focus-visible:ring-2 peer-focus-visible:ring-accent-ink ${
                value !== undefined && star <= value ? 'text-star' : 'text-muted/30'
              }`}
            >
              ★
            </span>
            <span className="sr-only">
              {star} star{star === 1 ? '' : 's'}, {STAR_LABELS[star - 1]}
            </span>
          </label>
        ))}
        {value !== undefined && (
          <span className="ml-2 text-sm text-muted">{STAR_LABELS[value - 1]}</span>
        )}
      </div>
      {error && (
        <p id={errorId} className={FIELD_ERROR_CLASS}>
          {error}
        </p>
      )}
    </fieldset>
  );
}
