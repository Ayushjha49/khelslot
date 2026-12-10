import type { CalendarCell } from './calendar-cells';
import { CalendarCellButton } from './CalendarCellButton';

export type CalendarColumn = {
  key: string;
  title: string;
  subtitle?: string;
  courtId: string;
  cells: CalendarCell[];
};

export type CalendarSelection = { courtId: string; startsAt: string };

type CalendarColumnsProps = {
  columns: CalendarColumn[];
  minColumnRem: number;
  selection: CalendarSelection | null;
  onSelect: (selection: CalendarSelection) => void;
};

/**
 * The grid itself, as side-by-side columns of slots. The day view passes one column per court,
 * the week view one column per date of a single court. Scrolls sideways on a phone.
 */
export function CalendarColumns({
  columns,
  minColumnRem,
  selection,
  onSelect,
}: CalendarColumnsProps) {
  return (
    <div className="overflow-x-auto pb-2">
      <div
        className="grid gap-2"
        style={{
          gridTemplateColumns: `repeat(${columns.length}, minmax(${minColumnRem}rem, 1fr))`,
        }}
      >
        {columns.map((column) => (
          <section key={column.key} aria-label={`${column.title} ${column.subtitle ?? ''}`}>
            <header className="mb-2 px-1">
              <h3 className="text-sm font-semibold text-ink">{column.title}</h3>
              {column.subtitle && <p className="text-xs text-muted">{column.subtitle}</p>}
            </header>
            {column.cells.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-2 text-xs text-muted">
                Closed
              </p>
            ) : (
              <ul className="space-y-1.5">
                {column.cells.map((cell) => (
                  <li key={cell.slot.startsAt}>
                    <CalendarCellButton
                      cell={cell}
                      isSelected={
                        selection?.courtId === column.courtId &&
                        selection.startsAt === cell.slot.startsAt
                      }
                      onSelect={() =>
                        onSelect({ courtId: column.courtId, startsAt: cell.slot.startsAt })
                      }
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
