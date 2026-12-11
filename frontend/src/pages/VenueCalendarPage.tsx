import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';

import { getApiErrorMessage } from '../api/api-client';
import type { VenueCalendar } from '../api/api-types';
import { Button } from '../components/Button';
import { ErrorMessage } from '../components/ErrorMessage';
import { FIELD_CLASS, TEXT_LINK_CLASS } from '../components/ui-classes';
import { type CalendarCell, toCalendarCells } from '../features/calendar/calendar-cells';
import {
  type CalendarColumn,
  CalendarColumns,
  type CalendarSelection,
} from '../features/calendar/CalendarColumns';
import { CalendarSlotPanel } from '../features/calendar/CalendarSlotPanel';
import { useVenueCalendar } from '../hooks/useVenueCalendar';
import { addDays, formatDateChip, formatLongDate, getKathmanduToday } from '../lib/kathmandu-date';

type CalendarView = 'day' | 'week';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The owner's calendar for one venue. Day view: every court side by side. Week view: one court,
 * seven days. Date, view and court live in the URL (?date=&view=&court=), so reload and the back
 * button keep the place. Clicking a slot opens its details: who booked, attendance, walk-ins, blocks.
 */
export function VenueCalendarPage() {
  const { venueId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const today = getKathmanduToday();
  const dateParam = searchParams.get('date');
  const date = dateParam && DATE_PATTERN.test(dateParam) ? dateParam : today;
  const view: CalendarView = searchParams.get('view') === 'week' ? 'week' : 'day';
  const days = view === 'week' ? 7 : 1;

  const { data: calendar, isPending, error } = useVenueCalendar(venueId, date, days);
  const [selection, setSelection] = useState<CalendarSelection | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // On a phone the panel sits under the grid: bring it into view when a slot is picked.
  useEffect(() => {
    if (selection) panelRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [selection]);

  const courtParam = searchParams.get('court');
  const weekCourt =
    calendar?.courts.find((court) => court.id === courtParam) ?? calendar?.courts[0];

  function updateParams(changes: Record<string, string>) {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) next.set(key, value);
    setSearchParams(next);
    setSelection(null);
  }

  if (isPending) return <p className="text-muted">Loading calendar…</p>;
  if (error) return <ErrorMessage message={getApiErrorMessage(error)} />;

  const columns = buildColumns(calendar, view, weekCourt?.id);
  const selected = findSelected(columns, selection);

  return (
    <div className="space-y-6">
      <title>Calendar · KhelSlot</title>
      <div className="space-y-2">
        <Link to="/owner" className="text-sm text-accent-ink hover:underline">
          ← My venues
        </Link>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-2xl font-bold text-ink">{calendar.venue.name}: calendar</h1>
          <div className="flex gap-4 text-sm">
            <Link to={`/owner/venues/${venueId}/dashboard`} className={TEXT_LINK_CLASS}>
              Dashboard
            </Link>
            <Link to={`/owner/venues/${venueId}`} className={TEXT_LINK_CLASS}>
              Edit venue
            </Link>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1" role="group" aria-label="View">
          {(['day', 'week'] as const).map((option) => (
            <Button
              key={option}
              variant="outline"
              aria-pressed={view === option}
              className={view === option ? 'border-ink' : ''}
              onClick={() => updateParams({ view: option })}
            >
              {option === 'day' ? 'Day' : 'Week'}
            </Button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            aria-label={view === 'day' ? 'Previous day' : 'Previous week'}
            onClick={() => updateParams({ date: addDays(date, -days) })}
          >
            ←
          </Button>
          <Button variant="ghost" onClick={() => updateParams({ date: today })}>
            Today
          </Button>
          <Button
            variant="ghost"
            aria-label={view === 'day' ? 'Next day' : 'Next week'}
            onClick={() => updateParams({ date: addDays(date, days) })}
          >
            →
          </Button>
        </div>
        <label className="sr-only" htmlFor="calendar-date">
          Go to date
        </label>
        <div className="w-44">
          <input
            id="calendar-date"
            type="date"
            value={date}
            onChange={(event) => event.target.value && updateParams({ date: event.target.value })}
            className={`${FIELD_CLASS} py-1.5`}
          />
        </div>
      </div>

      <p className="font-display text-lg font-semibold text-ink">
        {view === 'day'
          ? formatLongDate(date)
          : `${formatLongDate(date)} – ${formatLongDate(addDays(date, 6))}`}
      </p>

      {view === 'week' && calendar.courts.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Court">
          {calendar.courts.map((court) => (
            <Button
              key={court.id}
              // Same look as the players' court picker: lime fill for the chosen court.
              variant={court.id === weekCourt?.id ? 'primary' : 'secondary'}
              aria-pressed={court.id === weekCourt?.id}
              onClick={() => updateParams({ court: court.id })}
            >
              {court.name}
            </Button>
          ))}
        </div>
      )}

      {calendar.courts.length === 0 ? (
        <p className="text-muted">
          This venue has no courts yet.{' '}
          <Link to={`/owner/venues/${venueId}?tab=courts`} className={TEXT_LINK_CLASS}>
            Add one
          </Link>
          .
        </p>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
          <CalendarColumns
            columns={columns}
            // Seven day columns beside the panel need narrower columns than two or three courts.
            minColumnRem={view === 'week' ? 5.75 : 7.5}
            selection={selection}
            onSelect={setSelection}
          />
          <div ref={panelRef} className="lg:sticky lg:top-4">
            {selected ? (
              <CalendarSlotPanel
                courtId={selected.column.courtId}
                courtName={
                  calendar.courts.find((court) => court.id === selected.column.courtId)?.name ?? ''
                }
                cell={selected.cell}
                cellsFromHere={selected.column.cells.slice(selected.index)}
              />
            ) : (
              <p className="rounded-2xl border border-dashed border-border p-5 text-sm text-muted">
                Pick a slot to see who booked it, mark attendance, add a walk-in or block time.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Day view: one column per court. Week view: one column per date, for the chosen court. */
function buildColumns(
  calendar: VenueCalendar,
  view: CalendarView,
  weekCourtId: string | undefined,
): CalendarColumn[] {
  const courtCells = (courtId: string, dayIndex: number): CalendarCell[] => {
    const court = calendar.courts.find((candidate) => candidate.id === courtId);
    const day = court?.days[dayIndex];
    if (!day) return [];
    return toCalendarCells(
      day.slots,
      calendar.bookings.filter((booking) => booking.courtId === courtId),
      calendar.blocks.filter((block) => block.courtId === courtId),
    );
  };

  if (view === 'day') {
    return calendar.courts.map((court) => ({
      key: court.id,
      title: court.name,
      subtitle: court.isActive ? undefined : 'Inactive',
      courtId: court.id,
      cells: courtCells(court.id, 0),
    }));
  }
  if (!weekCourtId) return [];
  return calendar.dates.map((columnDate, index) => {
    const { weekday, dayMonth } = formatDateChip(columnDate);
    return {
      key: columnDate,
      title: weekday,
      subtitle: dayMonth,
      courtId: weekCourtId,
      cells: courtCells(weekCourtId, index),
    };
  });
}

function findSelected(columns: CalendarColumn[], selection: CalendarSelection | null) {
  if (!selection) return null;
  for (const column of columns) {
    if (column.courtId !== selection.courtId) continue;
    const index = column.cells.findIndex((cell) => cell.slot.startsAt === selection.startsAt);
    if (index >= 0) return { column, index, cell: column.cells[index]! };
  }
  return null;
}
