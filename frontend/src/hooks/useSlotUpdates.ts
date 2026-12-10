import { useEffect, useRef } from 'react';

import type { SlotUpdatedEvent } from '../api/api-types';
import { ensureSocketConnected, socket } from '../lib/socket';

/**
 * Joins several court rooms at once (one per court and date on screen) and calls `onSlotUpdated`
 * whenever one of them changes. The owner's calendar uses it to see players' holds, payments and
 * cancellations live. (useLiveCourtSlots does the same for the single grid a player looks at.)
 */
export function useSlotUpdates(rooms: SlotUpdatedEvent[], onSlotUpdated: () => void) {
  // Latest callback in a ref, so a new function each render doesn't leave and rejoin the rooms.
  const callbackRef = useRef(onSlotUpdated);
  useEffect(() => {
    callbackRef.current = onSlotUpdated;
  });

  // A string key: a new array with the same rooms must not re-run the effect.
  const roomsKey = rooms.map((room) => `${room.courtId}|${room.date}`).join(',');

  useEffect(() => {
    if (!roomsKey) return;
    const roomList = roomsKey.split(',').map((key) => {
      const [courtId = '', date = ''] = key.split('|');
      return { courtId, date };
    });
    const watched = new Set(roomsKey.split(','));

    // Rooms are forgotten when the connection drops: join again on every (re)connect, and
    // refetch after a reconnect because events may have been missed meanwhile.
    let hasJoined = false;
    const joinAll = () => {
      roomList.forEach((room) => socket.emit('court:join', room));
      if (hasJoined) callbackRef.current();
      hasJoined = true;
    };
    const handleSlotUpdated = (event: SlotUpdatedEvent) => {
      if (watched.has(`${event.courtId}|${event.date}`)) callbackRef.current();
    };

    socket.on('connect', joinAll);
    socket.on('slot:updated', handleSlotUpdated);
    if (socket.connected) joinAll();
    ensureSocketConnected();

    return () => {
      socket.off('connect', joinAll);
      socket.off('slot:updated', handleSlotUpdated);
      if (socket.connected) roomList.forEach((room) => socket.emit('court:leave', room));
    };
  }, [roomsKey]);
}
