// Import env first: if config is invalid, the process exits before anything else runs.
import { env } from './config/env.js';
import { app } from './app.js';
import { startExpireHoldsJob } from './jobs/expire-holds.job.js';

app.listen(env.PORT, () => {
  console.log(`API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});

// Background jobs start here, not in app.ts: tests import `app` and must not run cron timers.
startExpireHoldsJob();
