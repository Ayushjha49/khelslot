import { useState } from 'react';

import { getApiErrorMessage } from '../../api/api-client';
import {
  applyOwnerBookingAction,
  deleteBlock,
  type OwnerBookingAction,
} from '../../api/owner-bookings-api';
import type { OwnerBooking, Slot } from '../../api/api-types';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { ErrorMessage } from '../../components/ErrorMessage';
import { TEXT_LINK_CLASS } from '../../components/ui-classes';
import { useOwnerCalendarMutation } from '../../hooks/useOwnerCalendarMutation';
import { formatKathmanduTimeRange } from '../../lib/kathmandu-date';
import { formatRupees } from '../../lib/money';
import { BookingStatusBadge } from '../bookings/BookingStatusBadge';
import { BlockSlotForm } from './BlockSlotForm';
import type { CalendarCell } from './calendar-cells';
import { WalkInForm } from './WalkInForm';

type CalendarSlotPanelProps = {
  courtId: string;
  courtName: string;
  cell: CalendarCell;
  /** This cell and the ones after it on the same court and day, for "block until…". */
  cellsFromHere: CalendarCell[];
};

/** What the owner can see and do for the selected slot. */
export function CalendarSlotPanel({
  courtId,
  courtName,
  cell,
  cellsFromHere,
}: CalendarSlotPanelProps) {
  const timeRange =
    cell.kind === 'block'
      ? formatKathmanduTimeRange(cell.block.startsAt, cell.block.endsAt)
      : formatKathmanduTimeRange(cell.slot.startsAt, cell.slot.endsAt);

  return (
    <Card className="space-y-4 p-5">
      <div>
        <p className="text-sm font-semibold text-ink">{courtName}</p>
        <p className="text-sm text-muted">{timeRange}</p>
      </div>
      {cell.kind === 'booking' && <BookingDetails booking={cell.booking} />}
      {cell.kind === 'block' && <BlockDetails blockId={cell.block.id} reason={cell.block.reason} />}
      {cell.kind === 'empty' &&
        (cell.slot.status === 'AVAILABLE' ? (
          // A new key per slot resets the forms when the owner picks another slot.
          <FreeSlotActions
            key={`${courtId}|${cell.slot.startsAt}`}
            courtId={courtId}
            slot={cell.slot}
            freeSlotsFromHere={takeFreeSlots(cellsFromHere)}
          />
        ) : (
          <p className="text-sm text-muted">This slot has passed and nobody booked it.</p>
        ))}
    </Card>
  );
}

/** The selected slot plus the free slots right after it, stopping at the first taken one. */
function takeFreeSlots(cells: CalendarCell[]): Slot[] {
  const free: Slot[] = [];
  for (const cell of cells) {
    if (cell.kind !== 'empty' || cell.slot.status !== 'AVAILABLE') break;
    free.push(cell.slot);
  }
  return free;
}

const ACTION_LABELS: Record<OwnerBookingAction, string> = {
  complete: 'Mark played',
  'no-show': 'Mark no-show',
  cancel: 'Cancel walk-in',
};

function BookingDetails({ booking }: { booking: OwnerBooking }) {
  const mutation = useOwnerCalendarMutation((action: OwnerBookingAction) =>
    applyOwnerBookingAction(booking.id, action),
  );

  function handleAction(action: OwnerBookingAction) {
    if (action === 'cancel' && !window.confirm('Cancel this walk-in and free the slot?')) return;
    mutation.mutate(action);
  }

  const actions = [
    booking.canComplete && ('complete' as const),
    booking.canMarkNoShow && ('no-show' as const),
    booking.canCancel && ('cancel' as const),
  ].filter((action) => action !== false);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <BookingStatusBadge status={booking.status} />
        <span className="text-xs text-muted">
          {booking.source === 'WALK_IN' ? 'Walk-in, pays at the venue' : 'Booked online'}
          {booking.paymentStatus === 'COMPLETED' && ' · paid with Khalti'}
        </span>
      </div>
      <dl className="space-y-1 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Customer</dt>
          <dd className="text-right font-medium text-ink">{booking.customer?.name ?? '—'}</dd>
        </div>
        {booking.customer?.phone && (
          <div className="flex justify-between gap-4">
            <dt className="text-muted">Phone</dt>
            <dd>
              <a href={`tel:${booking.customer.phone}`} className={TEXT_LINK_CLASS}>
                {booking.customer.phone}
              </a>
            </dd>
          </div>
        )}
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Price</dt>
          <dd className="font-medium text-ink">{formatRupees(booking.pricePaisa)}</dd>
        </div>
      </dl>
      {booking.status === 'CONFIRMED' && actions.length === 0 && (
        <p className="text-xs text-muted">You can mark attendance once the booking has started.</p>
      )}
      {mutation.error && <ErrorMessage message={getApiErrorMessage(mutation.error)} />}
      {actions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {actions.map((action) => (
            <Button
              key={action}
              variant={
                action === 'complete' ? 'primary' : action === 'cancel' ? 'danger' : 'outline'
              }
              disabled={mutation.isPending}
              onClick={() => handleAction(action)}
            >
              {ACTION_LABELS[action]}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

function BlockDetails({ blockId, reason }: { blockId: string; reason: string | null }) {
  const mutation = useOwnerCalendarMutation(() => deleteBlock(blockId));
  return (
    <div className="space-y-3">
      <p className="text-sm text-ink">
        Blocked{reason ? `: ${reason}` : ''}. Players see these slots as unavailable.
      </p>
      {mutation.error && <ErrorMessage message={getApiErrorMessage(mutation.error)} />}
      <Button
        variant="danger"
        disabled={mutation.isPending}
        onClick={() => mutation.mutate(undefined)}
      >
        {mutation.isPending ? 'Removing…' : 'Remove block'}
      </Button>
    </div>
  );
}

type FreeSlotMode = 'walk-in' | 'block';

function FreeSlotActions({
  courtId,
  slot,
  freeSlotsFromHere,
}: {
  courtId: string;
  slot: Slot;
  freeSlotsFromHere: Slot[];
}) {
  const [mode, setMode] = useState<FreeSlotMode>('walk-in');
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">Free · {formatRupees(slot.pricePaisa)}</p>
      <div className="flex gap-2" role="group" aria-label="What to do with this slot">
        {(['walk-in', 'block'] as const).map((option) => (
          <Button
            key={option}
            variant="outline"
            aria-pressed={mode === option}
            onClick={() => setMode(option)}
            className={mode === option ? 'border-ink' : ''}
          >
            {option === 'walk-in' ? 'Add walk-in' : 'Block time'}
          </Button>
        ))}
      </div>
      {mode === 'walk-in' ? (
        <WalkInForm courtId={courtId} startsAt={slot.startsAt} />
      ) : (
        <BlockSlotForm courtId={courtId} slots={freeSlotsFromHere} />
      )}
    </div>
  );
}
