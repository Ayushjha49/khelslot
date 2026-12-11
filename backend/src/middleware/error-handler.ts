import type { ErrorRequestHandler, RequestHandler } from 'express';

import { AppError } from '../lib/app-error.js';

// No async wrapper needed: Express 5 catches a rejected promise from an async handler and
// passes it to `next(error)` for us, so a `throw` in any controller or service ends up here.

/** Runs when no route matched. Mounted after all routers. */
export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new AppError(404, `Route ${req.method} ${req.path} not found`, 'NOT_FOUND'));
};

/** The one place where errors become HTTP responses. Must be the last middleware. */
export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  if (error instanceof AppError) {
    res
      .status(error.statusCode)
      .json({ success: false, error: { code: error.code, message: error.message } });
    return;
  }

  // express.json() rejects a body it can't take: malformed JSON (400), too big (413), an unknown
  // charset (415)... These are the client's mistakes, so they keep their 4xx status. Before this
  // check existed, a too-big body fell through to the 500 below.
  const bodyError = getBodyParserError(error);
  if (bodyError) {
    res.status(bodyError.status).json({ success: false, error: bodyError.error });
    return;
  }

  // A bug or an outage. Log everything for us (with the request id), reveal nothing to the client.
  req.log.error({ err: error }, 'unhandled error');
  res.status(500).json({
    success: false,
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' },
  });
};

const BODY_ERRORS: Record<string, { code: string; message: string }> = {
  'entity.parse.failed': { code: 'INVALID_JSON', message: 'Malformed JSON body' },
  'entity.too.large': { code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' },
};

/** body-parser errors carry a `type` like 'entity.too.large' and a 4xx `status`. */
function getBodyParserError(error: unknown) {
  if (
    typeof error !== 'object' ||
    error === null ||
    !('type' in error) ||
    typeof error.type !== 'string' ||
    !('status' in error) ||
    typeof error.status !== 'number' ||
    error.status < 400 ||
    error.status >= 500
  ) {
    return null;
  }
  return {
    status: error.status,
    error: BODY_ERRORS[error.type] ?? { code: 'BAD_REQUEST', message: 'Invalid request body' },
  };
}
