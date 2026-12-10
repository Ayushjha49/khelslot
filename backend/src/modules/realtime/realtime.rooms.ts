/**
 * Room names, in one place so the code that joins a room and the code that emits to it can't
 * drift apart. A room is just a label on the server: Socket.io sends an event to every socket
 * that joined that label.
 */

/** Everyone looking at one court's slot grid for one Kathmandu date. */
export function courtRoom(courtId: string, date: string): string {
  return `court:${courtId}:${date}`;
}

/** The owner(s) of one venue, for booking notifications. */
export function venueRoom(venueId: string): string {
  return `venue:${venueId}`;
}
