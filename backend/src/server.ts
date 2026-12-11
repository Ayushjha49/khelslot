// Import env first: if config is invalid, the process exits before anything else runs.
import { env } from './config/env.js';
import { createServer } from 'node:http';

import { app } from './app.js';
import { startJobs } from './jobs/index.js';
import { logger } from './lib/logger.js';
import { initSocketServer } from './lib/socket.js';

// One HTTP server for both: Express answers normal requests, Socket.io takes over the
// connections that ask to upgrade to a WebSocket. Same port, same CORS origin.
const httpServer = createServer(app);
initSocketServer(httpServer);

httpServer.listen(env.PORT, () => {
  logger.info(`API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});

// Background jobs start here, not in app.ts: tests import `app` and must not run cron timers.
startJobs();
