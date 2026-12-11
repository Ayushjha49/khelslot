import { io, type Socket } from 'socket.io-client';

import { getAccessToken, refreshSession } from '../api/api-client';
import type { SlotUpdatedEvent, VenueBookingEvent } from '../api/api-types';

type ServerToClientEvents = {
  'slot:updated': (event: SlotUpdatedEvent) => void;
  'booking:confirmed': (event: VenueBookingEvent) => void;
  'booking:cancelled': (event: VenueBookingEvent) => void;
};
type ClientToServerEvents = {
  'court:join': (payload: SlotUpdatedEvent) => void;
  'court:leave': (payload: SlotUpdatedEvent) => void;
  'venue:join': (payload: { venueId: string }) => void;
  'venue:leave': (payload: { venueId: string }) => void;
};

// After a failed refresh we connect as a guest instead of retrying a dead token forever.
let isGuestFallback = false;

/**
 * The app's one WebSocket connection (Socket.io), shared by every component that listens.
 * Not connected until something needs it (`ensureSocketConnected`).
 *
 * `auth` is a function, not an object: Socket.io calls it on every (re)connect, so a reconnect
 * always sends the CURRENT access token, not the one from when the page loaded.
 */
export const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(
  // Straight to the API server, not through Vercel: Vercel rewrites don't carry WebSockets, and
  // the socket logs in with the access token, so it needs no cookie. Dev: same as the API URL.
  import.meta.env.VITE_SOCKET_URL ?? import.meta.env.VITE_API_URL,
  {
    autoConnect: false,
    withCredentials: true,
    auth: (send) => send({ token: isGuestFallback ? null : getAccessToken() }),
  },
);

/** Opens the connection if it isn't open or opening already. Safe to call from every effect. */
export function ensureSocketConnected(): void {
  if (!socket.active) socket.connect();
}

/** Reconnects with the current identity (after login/logout). Does nothing if never connected. */
export function reconnectSocket(): void {
  isGuestFallback = false;
  if (!socket.active) return;
  socket.disconnect();
  socket.connect();
}

// The server refuses an expired access token with "UNAUTHORIZED" (it lives 15 minutes, a tab can
// stay open longer). Refused connections are not retried by Socket.io, so: refresh, reconnect.
let isRefreshing = false;
socket.on('connect_error', (error) => {
  if (error.message !== 'UNAUTHORIZED' || isRefreshing) return;
  isRefreshing = true;
  refreshSession()
    .catch(() => {
      isGuestFallback = true;
    })
    .finally(() => {
      isRefreshing = false;
      socket.connect();
    });
});
