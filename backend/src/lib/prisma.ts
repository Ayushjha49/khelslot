import { PrismaPg } from '@prisma/adapter-pg';

import { env } from '../config/env.js';
import { PrismaClient } from '../generated/prisma/client.js';

// One client for the whole app: each PrismaClient owns a connection pool, so creating one per
// request would quickly exhaust Postgres connections. Services import this; controllers never do.
export const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: env.DATABASE_URL }),
});
