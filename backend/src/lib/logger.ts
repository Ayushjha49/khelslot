import { pino } from 'pino';

import { env } from '../config/env.js';

/**
 * The one logger for the API. Each line is a JSON object (`{"level":30,"time":…,"msg":"…"}`), so a
 * log service in production can search and filter by field (`reqId`, `job`, `bookingId`) instead
 * of grepping free text. In development, pino-pretty turns those lines into readable coloured text;
 * tests stay silent so the test output shows only test results.
 *
 * `redact` blanks secrets before a line is written: access tokens and refresh cookies must never
 * end up in a log file, where anyone with log access could replay them.
 */
export const logger = pino({
  level: env.LOG_LEVEL ?? (env.NODE_ENV === 'test' ? 'silent' : 'info'),
  redact: {
    paths: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
    censor: '[redacted]',
  },
  ...(env.NODE_ENV === 'development' && {
    transport: {
      target: 'pino-pretty',
      options: { translateTime: 'SYS:HH:MM:ss', ignore: 'pid,hostname', singleLine: true },
    },
  }),
});
