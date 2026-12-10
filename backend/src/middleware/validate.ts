import type { RequestHandler } from 'express';
import { z } from 'zod';

import { AppError } from '../lib/app-error.js';

type RequestSchemas = {
  body?: z.ZodType;
  query?: z.ZodType;
  params?: z.ZodType;
};

/**
 * Validates the parts of a request against Zod schemas before the controller runs.
 * Usage: router.post('/login', validate({ body: loginSchema }), login)
 *
 * The parsed (trimmed, lowercased, defaulted) body replaces `req.body`.
 * Express 5 makes `req.query` read-only, so parsed query/params go to
 * `res.locals.query` / `res.locals.params` instead.
 */
export function validate(schemas: RequestSchemas): RequestHandler {
  return (req, res, next) => {
    const issues: string[] = [];

    for (const part of ['body', 'query', 'params'] as const) {
      const schema = schemas[part];
      if (!schema) continue;

      // Missing body (no Content-Type) arrives as undefined; validate it as an empty object.
      const result = schema.safeParse(req[part] ?? {});
      if (!result.success) {
        for (const issue of result.error.issues) {
          const field = issue.path.join('.') || part;
          issues.push(`${field}: ${issue.message}`);
        }
        continue;
      }

      if (part === 'body') req.body = result.data;
      else res.locals[part] = result.data;
    }

    if (issues.length > 0) {
      next(new AppError(400, issues.join('; '), 'VALIDATION_ERROR'));
      return;
    }
    next();
  };
}
