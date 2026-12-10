/**
 * An error we expect and want to show to the client, e.g. "email already registered".
 * Services throw it; the central error handler turns it into
 * `{ success: false, error: { code, message } }` with `statusCode`.
 * Anything that is NOT an AppError is treated as a bug: logged, and hidden behind a generic 500.
 */
export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    // Machine-readable, stable: the frontend can branch on `code` without parsing the message.
    public readonly code: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}
