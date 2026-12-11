import { buttonClass } from '../../components/ui-classes';

type FilterPillsProps<Value extends string> = {
  label: string;
  options: readonly { value: Value; label: string }[];
  value: Value;
  onChange: (value: Value) => void;
};

/** A row of pill buttons for one filter; the selected one is filled. */
export function FilterPills<Value extends string>({
  label,
  options,
  value,
  onChange,
}: FilterPillsProps<Value>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={buttonClass(option.value === value ? 'secondary' : 'outline', 'px-4 py-1.5')}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
