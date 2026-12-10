import type { ErrorRequestHandler, RequestHandler } from 'express';

import { AppError } from '../lib/app-error.js';

// No async wrapper needed: Express 5 catches a rejected promise from an async handler and
// passes it to `next(error)` for us, so a `throw` in any controller or service ends up here.

/** Runs when no route matched. Mounted after all routers. */
export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new AppError(404, `Route ${req.method} ${req.path} not found`, 'NOT_FOUND'));
};

/** The one place where errors become HTTP responses. Must be the last middleware. */
export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof AppError) {
    res
      .status(error.statusCode)
      .json({ success: false, error: { code: error.code, message: error.message } });
    return;
  }

  // express.json() throws this (status 400, type 'entity.parse.failed') on malformed JSON.
  if (isBodyParseError(error)) {
    res
      .status(400)
      .json({ success: false, error: { code: 'INVALID_JSON', message: 'Malformed JSON body' } });
    return;
  }

  // A bug or an outage. Log everything for us, reveal nothing to the client.
  console.error(error);
  res.status(500).json({
    success: false,
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' },
  });
};

function isBodyParseError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'type' in error &&
    error.type === 'entity.parse.failed'
  );
}
