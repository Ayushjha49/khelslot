import { formatDateChip } from '../../lib/kathmandu-date';

type DateStripProps = {
  dates: string[];
  selectedDate: string;
  onDateSelect: (date: string) => void;
};

/** A row of the bookable days; scrolls sideways on a phone. */
export function DateStrip({ dates, selectedDate, onDateSelect }: DateStripProps) {
  return (
    <div
      className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2"
      role="group"
      aria-label="Pick a date"
    >
      {dates.map((date, index) => {
        const { weekday, dayMonth } = formatDateChip(date);
        const isSelected = date === selectedDate;
        return (
          <button
            key={date}
            type="button"
            onClick={() => onDateSelect(date)}
            aria-pressed={isSelected}
            className={`flex min-w-16 shrink-0 flex-col items-center rounded-xl border px-3 py-2 text-sm transition-colors ${
              isSelected
                ? 'border-accent bg-accent text-on-accent'
                : 'border-border bg-surface text-ink hover:border-accent-ink'
            }`}
          >
            <span className="font-medium">{index === 0 ? 'Today' : weekday}</span>
            <span className={isSelected ? 'text-on-accent' : 'text-muted'}>{dayMonth}</span>
          </button>
        );
      })}
    </div>
  );
}
