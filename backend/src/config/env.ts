import { z } from 'zod';

/**
 * Single source of truth for environment variables.
 * Everything else imports `env` from here; nobody reads `process.env` directly.
 * If anything is missing or malformed, we crash at startup with a clear message
 * instead of failing later in some unrelated request.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  // Env vars are always strings; `coerce` turns "4000" into the number 4000.
  PORT: z.coerce.number().int().positive().default(4000),

  // Required, no default: if missing, crash at startup instead of failing quietly later.
  FRONTEND_URL: z.url({ protocol: /^https?$/ }).transform((value) => new URL(value).origin),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    console.error('Invalid environment variables:');
    for (const issue of result.error.issues) {
      console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
    }
    console.error('Compare backend/.env with backend/.env.example.');
    process.exit(1);
  }

  return result.data;
}

export const env = loadEnv();
