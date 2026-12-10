import { afterAll, beforeEach } from 'vitest';

import { prisma } from '../lib/prisma.js';

// Safety net: this file wipes data. Refuse to run against anything but the test database.
if (!process.env.DATABASE_URL?.includes('/khelslot_test')) {
  throw new Error('Tests must run against the khelslot_test database (see .env.test)');
}

// Every test starts from an empty database, so tests can't depend on each other's leftovers.
// CASCADE also empties every table that references users (refresh tokens, venues, bookings...).
beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE TABLE users CASCADE`;
});

afterAll(async () => {
  await prisma.$disconnect();
});
