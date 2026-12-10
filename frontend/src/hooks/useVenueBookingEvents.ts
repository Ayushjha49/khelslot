import { useEffect, useRef } from 'react';

import type { VenueBookingEvent } from '../api/api-types';
import { ensureSocketConnected, socket } from '../lib/socket';

export type VenueBookingEventType = 'booking:confirmed' | 'booking:cancelled';

/**
 * Joins the owner's venue rooms and calls `onBookingEvent` for every paid booking or
 * cancellation at one of them. The server checks ownership when joining.
 */
export function useVenueBookingEvents(
  venueIds: string[],
  onBookingEvent: (type: VenueBookingEventType, event: VenueBookingEvent) => void,
) {
  // Latest callback in a ref, so a new function each render doesn't leave and rejoin the rooms.
  const callbackRef = useRef(onBookingEvent);
  useEffect(() => {
    callbackRef.current = onBookingEvent;
  });

  // A string key: a new array with the same ids must not re-run the effect.
  const venueIdsKey = venueIds.join(',');

  useEffect(() => {
    if (!venueIdsKey) return;
    const ids = venueIdsKey.split(',');

    const joinAll = () => ids.forEach((venueId) => socket.emit('venue:join', { venueId }));
    const handleConfirmed = (event: VenueBookingEvent) =>
      callbackRef.current('booking:confirmed', event);
    const handleCancelled = (event: VenueBookingEvent) =>
      callbackRef.current('booking:cancelled', event);

    socket.on('connect', joinAll);
    socket.on('booking:confirmed', handleConfirmed);
    socket.on('booking:cancelled', handleCancelled);
    if (socket.connected) joinAll();
    ensureSocketConnected();

    return () => {
      socket.off('connect', joinAll);
      socket.off('booking:confirmed', handleConfirmed);
      socket.off('booking:cancelled', handleCancelled);
      if (socket.connected) ids.forEach((venueId) => socket.emit('venue:leave', { venueId }));
    };
  }, [venueIdsKey]);
}
