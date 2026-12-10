import type { Server, Socket } from 'socket.io';
import type { z } from 'zod';

import { AppError } from '../../lib/app-error.js';
import { verifyAccessToken } from '../auth/auth.tokens.js';
import { getOwnedVenueOrThrow } from '../venues/venues.service.js';
import { courtRoom, venueRoom } from './realtime.rooms.js';
import { courtRoomSchema, venueRoomSchema } from './realtime.schema.js';
import type {
  Ack,
  ClientToServerEvents,
  ServerToClientEvents,
  SocketData,
} from './realtime.types.js';

export type RealtimeServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;
type RealtimeSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

/**
 * Runs once per connection, before any event. Same idea as `requireAuth`, but optional: slot
 * rooms are public (anyone can GET slots), so no token = guest. A token that is present but
 * invalid or expired is refused with "UNAUTHORIZED", so the client knows to refresh it and
 * reconnect instead of silently becoming a guest.
 */
export function authenticateSocket(socket: RealtimeSocket, next: (error?: Error) => void) {
  const token: unknown = socket.handshake.auth.token;
  if (token === undefined || token === null || token === '') {
    socket.data.user = null;
    next();
    return;
  }
  try {
    if (typeof token !== 'string') throw new Error('token must be a string');
    socket.data.user = verifyAccessToken(token);
    next();
  } catch {
    next(new Error('UNAUTHORIZED'));
  }
}

/** Turns a thrown error into the ack shape. Unexpected errors are logged and hidden, like HTTP. */
function toAckError(error: unknown) {
  if (error instanceof AppError) {
    return { success: false as const, error: { code: error.code, message: error.message } };
  }
  console.error('[realtime] unexpected error', error);
  return {
    success: false as const,
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' },
  };
}

function parse<T>(schema: z.ZodType<T>, payload: unknown): T {
  const result = schema.safeParse(payload);
  if (!result.success) {
    const message = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'payload'}: ${issue.message}`)
      .join('; ');
    throw new AppError(400, message, 'VALIDATION_ERROR');
  }
  return result.data;
}

/**
 * Wraps a command handler: runs it, answers the ack with success or the error. The client may
 * leave out the ack callback; then the answer is simply dropped.
 */
function command(handler: (payload: unknown) => Promise<void> | void) {
  return async (payload: unknown, ack?: Ack) => {
    const respond = typeof ack === 'function' ? ack : () => {};
    try {
      await handler(payload);
      respond({ success: true });
    } catch (error) {
      respond(toAckError(error));
    }
  };
}

/** Registers the commands a connected socket may send. */
export function registerRealtimeHandlers(io: RealtimeServer) {
  io.use(authenticateSocket);

  io.on('connection', (socket) => {
    // Slot rooms: public, like GET /api/courts/:courtId/slots. Joining a room for a court that
    // doesn't exist is harmless: nothing is ever emitted there.
    socket.on(
      'court:join',
      command(async (payload) => {
        const { courtId, date } = parse(courtRoomSchema, payload);
        await socket.join(courtRoom(courtId, date));
      }),
    );
    socket.on(
      'court:leave',
      command(async (payload) => {
        const { courtId, date } = parse(courtRoomSchema, payload);
        await socket.leave(courtRoom(courtId, date));
      }),
    );

    // Venue rooms carry booking details, so only that venue's owner may listen. The check is
    // the same ownership rule as every HTTP write (getOwnedVenueOrThrow), done once at join.
    socket.on(
      'venue:join',
      command(async (payload) => {
        const { venueId } = parse(venueRoomSchema, payload);
        const user = socket.data.user;
        if (!user) throw new AppError(401, 'Log in to receive venue updates', 'UNAUTHORIZED');
        if (user.role !== 'OWNER') {
          throw new AppError(403, 'Only venue owners can receive venue updates', 'FORBIDDEN');
        }
        await getOwnedVenueOrThrow(venueId, user.id);
        await socket.join(venueRoom(venueId));
      }),
    );
    socket.on(
      'venue:leave',
      command(async (payload) => {
        const { venueId } = parse(venueRoomSchema, payload);
        await socket.leave(venueRoom(venueId));
      }),
    );
  });
}
