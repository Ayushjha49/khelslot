import type { AuthUser } from '../auth/auth.tokens.js';

/**
 * The Socket.io contract, typed once so the server can't emit a misspelled event or a wrong
 * payload. The frontend keeps its own copy in `frontend/src/api/api-types.ts`.
 *
 * Naming (docs/CONVENTIONS.md): server → client events are `entity:pastTenseAction`, client →
 * server commands are `entity:verb`.
 */

/** "Something on this court on this Kathmandu date changed: refetch its slots." */
export type SlotUpdatedEvent = { courtId: string; date: string };

/** What a venue's owner sees about a booking. No player name or phone: a toast doesn't need them. */
export type VenueBookingEvent = {
  bookingId: string;
  venueId: string;
  courtId: string;
  courtName: string;
  startsAt: string;
  endsAt: string;
  pricePaisa: number;
};

/** Every command answers through an acknowledgement, in the same shape as the HTTP API. */
export type AckResponse =
  { success: true } | { success: false; error: { code: string; message: string } };

export type Ack = (response: AckResponse) => void;

export type ServerToClientEvents = {
  'slot:updated': (event: SlotUpdatedEvent) => void;
  'booking:confirmed': (event: VenueBookingEvent) => void;
  'booking:cancelled': (event: VenueBookingEvent) => void;
};

// Payloads are `unknown` on purpose: they come from the network and go through Zod first.
export type ClientToServerEvents = {
  'court:join': (payload: unknown, ack?: Ack) => void;
  'court:leave': (payload: unknown, ack?: Ack) => void;
  'venue:join': (payload: unknown, ack?: Ack) => void;
  'venue:leave': (payload: unknown, ack?: Ack) => void;
};

/** Set by the handshake middleware: who is on the other end, or null for a guest. */
export type SocketData = { user: AuthUser | null };
