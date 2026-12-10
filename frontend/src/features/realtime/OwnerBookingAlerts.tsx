import { useCallback, useState } from 'react';

import type { VenueBookingEvent } from '../../api/api-types';
import type { ToastMessage } from '../../components/Toast';
import { ToastStack } from '../../components/ToastStack';
import { useMyVenues } from '../../hooks/useMyVenues';
import {
  type VenueBookingEventType,
  useVenueBookingEvents,
} from '../../hooks/useVenueBookingEvents';
import { formatKathmanduTimeRange } from '../../lib/kathmandu-date';
import { formatRupees } from '../../lib/money';

/** Keeps the screen calm when many events land at once. */
const MAX_VISIBLE_TOASTS = 4;

function toToast(type: VenueBookingEventType, event: VenueBookingEvent): ToastMessage {
  const what = `${event.courtName} · ${formatKathmanduTimeRange(event.startsAt, event.endsAt)} · ${formatRupees(event.pricePaisa)}`;
  return type === 'booking:confirmed'
    ? { id: `${type}:${event.bookingId}`, tone: 'success', title: 'New booking', body: what }
    : {
        id: `${type}:${event.bookingId}`,
        tone: 'warning',
        title: 'Paid booking cancelled',
        body: `${what}. The player is owed a refund.`,
      };
}

/**
 * Live booking notifications for owners, on every owner page: a paid booking or a cancelled
 * paid booking at any of their venues shows up as a toast.
 */
export function OwnerBookingAlerts() {
  const { data: venues } = useMyVenues();
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const handleBookingEvent = useCallback(
    (type: VenueBookingEventType, event: VenueBookingEvent) => {
      const toast = toToast(type, event);
      // Same id = same news (e.g. two tabs of the same event): show it once.
      setToasts((current) =>
        [...current.filter((existing) => existing.id !== toast.id), toast].slice(
          -MAX_VISIBLE_TOASTS,
        ),
      );
    },
    [],
  );
  useVenueBookingEvents(venues?.map((venue) => venue.id) ?? [], handleBookingEvent);

  const handleDismiss = useCallback(
    (id: string) => setToasts((current) => current.filter((toast) => toast.id !== id)),
    [],
  );

  return <ToastStack toasts={toasts} onDismiss={handleDismiss} />;
}
