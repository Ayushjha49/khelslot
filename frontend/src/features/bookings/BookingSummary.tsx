import { useMutation, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { Link, useLocation, useNavigate } from 'react-router';

import { getApiErrorMessage } from '../../api/api-client';
import type { ApiErrorBody, Slot } from '../../api/api-types';
import { createBooking } from '../../api/bookings-api';
import { Button } from '../../components/Button';
import { ErrorMessage } from '../../components/ErrorMessage';
import { useAuth } from '../../hooks/useAuth';
import { formatKathmanduTimeRange } from '../../lib/kathmandu-date';
import { formatRupees } from '../../lib/money';
import { COURT_SLOTS_KEY } from '../slots/slot-query-keys';
import { MY_BOOKINGS_KEY } from './booking-query-keys';

type BookingSummaryProps = {
  courtId: string;
  courtName: string;
  slot: Slot;
  onClose: () => void;
};

// Errors that mean "this slot is gone": the grid is out of date and must be reloaded.
const SLOT_GONE_CODES = new Set(['SLOT_TAKEN', 'SLOT_UNAVAILABLE', 'SLOT_IN_PAST', 'INVALID_SLOT']);

/**
 * What the player is about to book, and the button that places the 10-minute hold.
 * The price shown is the one from the slot grid; the server charges its own calculation anyway.
 */
export function BookingSummary({ courtId, courtName, slot, onClose }: BookingSummaryProps) {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const hold = useMutation({
    mutationFn: () => createBooking(courtId, slot.startsAt),
    onSuccess: async (booking) => {
      await queryClient.invalidateQueries({ queryKey: MY_BOOKINGS_KEY });
      void queryClient.invalidateQueries({ queryKey: COURT_SLOTS_KEY });
      navigate(`/bookings/${booking.id}`);
    },
    onError: (error) => {
      const code = axios.isAxiosError<ApiErrorBody>(error)
        ? error.response?.data?.error?.code
        : undefined;
      // Someone else was faster: show the grid as it is now, so the slot turns "On hold".
      if (code && SLOT_GONE_CODES.has(code)) {
        void queryClient.invalidateQueries({ queryKey: COURT_SLOTS_KEY });
      }
    },
  });

  return (
    <div
      className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4"
      aria-live="polite"
    >
      <div>
        <h4 className="font-semibold text-slate-900">Your booking</h4>
        <p className="text-sm text-slate-700">
          {courtName} · {formatKathmanduTimeRange(slot.startsAt, slot.endsAt)}
        </p>
        <p className="text-lg font-semibold text-slate-900">{formatRupees(slot.pricePaisa)}</p>
      </div>

      {hold.error && <ErrorMessage message={getApiErrorMessage(hold.error)} />}

      {!user ? (
        <p className="text-sm text-slate-700">
          {/* Come back to this venue, court and date after logging in. */}
          <Link
            to="/login"
            state={{ from: `${location.pathname}${location.search}` }}
            className="font-medium text-emerald-700 underline"
          >
            Log in
          </Link>{' '}
          as a player to book this slot.
        </p>
      ) : user.role !== 'PLAYER' ? (
        <p className="text-sm text-slate-700">Only player accounts can book slots online.</p>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => hold.mutate()} disabled={hold.isPending}>
              {hold.isPending ? 'Holding…' : 'Hold this slot'}
            </Button>
            <Button variant="secondary" onClick={onClose} disabled={hold.isPending}>
              Pick another
            </Button>
          </div>
          <p className="text-xs text-slate-600">
            We keep the slot for you for 10 minutes while you pay.
          </p>
        </div>
      )}
    </div>
  );
}
