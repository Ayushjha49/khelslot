import { randomUUID } from 'node:crypto';

import { pinoHttp } from 'pino-http';

import { logger } from '../lib/logger.js';

const REQUEST_ID_HEADER = 'x-request-id';
// Accept an id from a proxy in front of us (Render, a load balancer) only if it looks harmless:
// it's copied into every log line, so a client must not be able to stuff arbitrary text there.
const SAFE_REQUEST_ID = /^[\w-]{1,64}$/;

/**
 * Gives every request an id, sends it back in the `X-Request-Id` response header, and logs one
 * line per finished request (method, url, status, time taken). Handlers log through `req.log`,
 * which carries the same `reqId`: when a player reports "booking failed, id 3f2a…", one search
 * finds every line that request wrote.
 */
export const requestLogger = pinoHttp({
  logger,
  genReqId: (req, res) => {
    const incoming = req.headers[REQUEST_ID_HEADER];
    const id =
      typeof incoming === 'string' && SAFE_REQUEST_ID.test(incoming) ? incoming : randomUUID();
    res.setHeader('X-Request-Id', id);
    return id;
  },
  // `req.log` (and the end-of-request line) carry just `reqId`, not the whole request again.
  quietReqLogger: true,
  customAttributeKeys: { reqId: 'reqId' },
  // 5xx are our bugs (error), 4xx are the client's mistakes (warn would be noise: info).
  customLogLevel: (_req, res, error) => (error || res.statusCode >= 500 ? 'error' : 'info'),
  // The health check is polled by the host every few seconds; logging it would drown the rest.
  autoLogging: { ignore: (req) => req.url === '/api/health' },
  // The default request serializer logs every header; method and url are what we search by.
  serializers: {
    // `remoteAddress` is the TCP peer, `forwardedFor` the chain each proxy appended to, and `ip`
    // what Express picked from it (req.ip, after trust proxy). Reading the three side by side in
    // the production logs is how TRUST_PROXY_HOPS is chosen: `ip` must be the visitor's address.
    req: (req: {
      method: string;
      url: string;
      remoteAddress?: string;
      raw: { ip?: string; headers: Record<string, string | string[] | undefined> };
    }) => ({
      method: req.method,
      url: req.url,
      ip: req.raw.ip,
      remoteAddress: req.remoteAddress,
      forwardedFor: req.raw.headers['x-forwarded-for'],
    }),
    res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
  },
});
