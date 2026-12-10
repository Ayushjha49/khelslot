import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import type { SlotUpdatedEvent } from '../api/api-types';
import { courtSlotsKey } from '../features/slots/slot-query-keys';
import { ensureSocketConnected, socket } from '../lib/socket';

/**
 * Keeps one court's slot grid live: joins the court's room for that date while the grid is on
 * screen, and refetches the slots whenever the server says they changed.
 *
 * The event says only WHAT changed (court + date), not how: the grid refetches from the API, which
 * stays the one place that decides PAST/BOOKED/HELD/BLOCKED and prices.
 */
export function useLiveCourtSlots(courtId: string, date: string) {
  const queryClient = useQueryClient();

  useEffect(() => {
    const room = { courtId, date };
    const refetchSlots = () =>
      void queryClient.invalidateQueries({ queryKey: courtSlotsKey(courtId, date) });

    // The server forgets a socket's rooms when the connection drops, so join again on every
    // (re)connect. After a drop, events may have been missed meanwhile: refetch to catch up.
    let hasJoined = false;
    const join = () => {
      socket.emit('court:join', room);
      if (hasJoined) refetchSlots();
      hasJoined = true;
    };
    const handleSlotUpdated = (event: SlotUpdatedEvent) => {
      if (event.courtId === courtId && event.date === date) refetchSlots();
    };

    socket.on('connect', join);
    socket.on('slot:updated', handleSlotUpdated);
    if (socket.connected) join();
    ensureSocketConnected();

    return () => {
      socket.off('connect', join);
      socket.off('slot:updated', handleSlotUpdated);
      if (socket.connected) socket.emit('court:leave', room);
    };
  }, [courtId, date, queryClient]);
}
