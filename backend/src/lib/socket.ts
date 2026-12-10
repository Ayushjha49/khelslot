import type { Server as HttpServer } from 'node:http';

import { Server } from 'socket.io';

import { env } from '../config/env.js';
import {
  type RealtimeServer,
  registerRealtimeHandlers,
} from '../modules/realtime/realtime.handlers.js';
import { courtRoom, venueRoom } from '../modules/realtime/realtime.rooms.js';
import type { VenueBookingEvent } from '../modules/realtime/realtime.types.js';
import { addDays, getKathmanduDate } from './time.js';

/**
 * The one Socket.io server, attached to the same HTTP server (and port) as Express.
 * `null` until server.ts starts it: in Supertest tests and scripts there is no socket server,
 * and every emit below quietly does nothing.
 */
let io: RealtimeServer | null = null;

export function initSocketServer(httpServer: HttpServer): RealtimeServer {
  // Same CORS rule as the HTTP API: only our frontend may connect from a browser.
  io = new Server(httpServer, { cors: { origin: env.FRONTEND_URL, credentials: true } });
  registerRealtimeHandlers(io);
  return io;
}

/** Closes all connections; tests call it so the next test file starts clean. */
export async function closeSocketServer(): Promise<void> {
  const server = io;
  io = null;
  await server?.close();
}

/**
 * Tells everyone viewing this slot's court and day to refetch. Call it only AFTER the database
 * change is committed: announcing a change that then rolls back would make clients refetch the
 * old state at best, and show a wrong one if the event carried data.
 */
export function emitSlotUpdated(courtId: string, startsAt: Date): void {
  const date = getKathmanduDate(startsAt);
  io?.to(courtRoom(courtId, date)).emit('slot:updated', { courtId, date });
}

/**
 * Same, for something that may span several days (a block): one event per Kathmandu date it
 * touches. The end is exclusive, so a block ending exactly at midnight doesn't touch the next day.
 */
export function emitSlotsUpdatedBetween(courtId: string, startsAt: Date, endsAt: Date): void {
  const lastDate = getKathmanduDate(new Date(endsAt.getTime() - 1));
  for (let date = getKathmanduDate(startsAt); date <= lastDate; date = addDays(date, 1)) {
    io?.to(courtRoom(courtId, date)).emit('slot:updated', { courtId, date });
  }
}

/** Booking news for the venue's owner (a toast in the owner area). Also only after commit. */
export function emitVenueBookingEvent(
  event: 'booking:confirmed' | 'booking:cancelled',
  payload: VenueBookingEvent,
): void {
  io?.to(venueRoom(payload.venueId)).emit(event, payload);
}
