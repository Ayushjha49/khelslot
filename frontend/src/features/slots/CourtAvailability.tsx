import { useSearchParams } from 'react-router';

import { getApiErrorMessage } from '../../api/api-client';
import type { PublicCourt } from '../../api/api-types';
import { Button } from '../../components/Button';
import { ErrorMessage } from '../../components/ErrorMessage';
import { useCourtSlots } from '../../hooks/useCourtSlots';
import { formatLongDate } from '../../lib/kathmandu-date';
import { DateStrip } from './DateStrip';
import { SlotGrid } from './SlotGrid';
import { SlotGridSkeleton } from './SlotGridSkeleton';
import { SlotLegend } from './SlotLegend';
import { getBookableDates } from './slot-window';

/**
 * Court picker + date strip + slot grid. The chosen court and date live in the URL
 * (?court=…&date=…) like the venue filters, so a refresh or a shared link shows the same day.
 * Values that aren't valid any more (yesterday's date, a removed court) fall back to the first.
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

  function select(courtId: string, date: string) {
    // replace: picking dates shouldn't fill the Back button's history.
    setSearchParams({ court: courtId, date }, { replace: true, preventScrollReset: true });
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
        <h3 className="font-medium text-slate-900">
          {selectedCourt.name} · {formatLongDate(selectedDate)}
        </h3>
        <SlotLegend />
      </div>

      {isPending ? (
        <SlotGridSkeleton />
      ) : error ? (
        <div className="space-y-2">
          <ErrorMessage message={getApiErrorMessage(error)} />
          <Button variant="secondary" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      ) : data.slots.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 bg-white p-6 text-center text-slate-600">
          Closed on this day. Try another date.
        </p>
      ) : (
        <div className={isPlaceholderData ? 'opacity-60 transition-opacity' : ''}>
          <SlotGrid slots={data.slots} />
        </div>
      )}
      <p className="text-xs text-slate-500">All times are Nepal time.</p>
    </div>
  );
}
