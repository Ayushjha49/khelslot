import { existsSync } from 'node:fs';
import { defineConfig, env } from 'prisma/config';

// Prisma 7 no longer reads .env by itself. The official docs use `dotenv`, but Node 22 has the
// same feature built in (the project uses Node's `--env-file` instead of dotenv everywhere, so we stay consistent).
// In production there is no .env file: the host injects real env vars, so a missing file is fine.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    // Prisma 7 never seeds automatically (not even after `migrate reset`): run `npm run db:seed`.
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // `env()` throws a clear error if DATABASE_URL is missing, instead of connecting to nothing.
    url: env('DATABASE_URL'),
  },
});
