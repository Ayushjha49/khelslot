import { useSearchParams } from 'react-router';

import { getApiErrorMessage } from '../../api/api-client';
import type { PublicCourt, Slot } from '../../api/api-types';
import { Button } from '../../components/Button';
import { ErrorMessage } from '../../components/ErrorMessage';
import { useCourtSlots } from '../../hooks/useCourtSlots';
import { useLiveCourtSlots } from '../../hooks/useLiveCourtSlots';
import { formatLongDate } from '../../lib/kathmandu-date';
import { BookingSummary } from '../bookings/BookingSummary';
import { DateStrip } from './DateStrip';
import { SlotGrid } from './SlotGrid';
import { SlotGridSkeleton } from './SlotGridSkeleton';
import { SlotLegend } from './SlotLegend';
import { getBookableDates } from './slot-window';

/**
 * Court picker + date strip + slot grid + booking summary. The chosen court, date and slot live in
 * the URL (?court=…&date=…&slot=…) like the venue filters, so a refresh, a shared link or the trip
 * through the login page comes back to the same choice. Values that aren't valid any more
 * (yesterday's date, a removed court, a slot someone else took) fall back to the first / none.
 */
export function CourtAvailability({ courts }: { courts: PublicCourt[] }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const dates = getBookableDates();

  const courtParam = searchParams.get('court');
  const selectedCourt = courts.find((court) => court.id === courtParam) ?? courts[0]!;
  const dateParam = searchParams.get('date') ?? '';
  const selectedDate = dates.includes(dateParam) ? dateParam : dates[0]!;

  const { data, isPending, isPlaceholderData, error, refetch } = useCourtSlots(
    selectedCourt.id,
    selectedDate,
  );
  // Someone else books, cancels or lets a hold lapse → this grid refetches within a moment.
  useLiveCourtSlots(selectedCourt.id, selectedDate);

  // Only an AVAILABLE slot of the day on screen counts: once the grid refreshes and shows it
  // taken, the summary disappears by itself.
  const slotParam = searchParams.get('slot');
  const selectedSlot = isPlaceholderData
    ? undefined
    : data?.slots.find((slot) => slot.startsAt === slotParam && slot.status === 'AVAILABLE');

  function select(courtId: string, date: string, slot?: Slot) {
    // replace: picking dates shouldn't fill the Back button's history.
    const params: Record<string, string> = { court: courtId, date };
    if (slot) params.slot = slot.startsAt;
    setSearchParams(params, { replace: true, preventScrollReset: true });
  }

  return (
    <div className="space-y-4">
      {courts.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Pick a court">
          {courts.map((court) => (
            <Button
              key={court.id}
              variant={court.id === selectedCourt.id ? 'primary' : 'secondary'}
              aria-pressed={court.id === selectedCourt.id}
              onClick={() => select(court.id, selectedDate)}
            >
              {court.name}
            </Button>
          ))}
        </div>
      )}

      <DateStrip
        dates={dates}
        selectedDate={selectedDate}
        onDateSelect={(date) => select(selectedCourt.id, date)}
      />

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-medium text-ink">
          {selectedCourt.name} · {formatLongDate(selectedDate)}
        </h3>
        <SlotLegend />
      </div>

      {isPending ? (
        <SlotGridSkeleton />
      ) : error ? (
        <div className="space-y-2">
          <ErrorMessage message={getApiErrorMessage(error)} />
          <Button variant="outline" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      ) : data.slots.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border bg-surface p-6 text-center text-muted">
          Closed on this day. Try another date.
        </p>
      ) : (
        <div className={isPlaceholderData ? 'opacity-60 transition-opacity' : ''}>
          <SlotGrid
            slots={data.slots}
            selectedStartsAt={selectedSlot?.startsAt ?? null}
            onSlotSelect={(slot) => select(selectedCourt.id, selectedDate, slot)}
          />
        </div>
      )}
      {selectedSlot && (
        <BookingSummary
          courtId={selectedCourt.id}
          courtName={selectedCourt.name}
          slot={selectedSlot}
          onClose={() => select(selectedCourt.id, selectedDate)}
        />
      )}
      <p className="text-xs text-muted">All times are Nepal time.</p>
    </div>
  );
}
