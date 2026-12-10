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
            className={`flex min-w-16 shrink-0 flex-col items-center rounded-md border px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-600/40 focus:outline-none ${
              isSelected
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span className="font-medium">{index === 0 ? 'Today' : weekday}</span>
            <span className={isSelected ? 'text-emerald-50' : 'text-slate-500'}>{dayMonth}</span>
          </button>
        );
      })}
    </div>
  );
}
