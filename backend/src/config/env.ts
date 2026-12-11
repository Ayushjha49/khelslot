import { z } from 'zod';

/**
 * Single source of truth for environment variables.
 * Everything else imports `env` from here; nobody reads `process.env` directly.
 * If anything is missing or malformed, we crash at startup with a clear message
 * instead of failing later in some unrelated request.
 */
// `CLOUDINARY_API_KEY=` (empty, as in .env.example) means "not set", not "set to an empty string".
function optional<T extends z.ZodType>(schema: T) {
  return z.preprocess((value) => (value === '' ? undefined : value), schema.optional());
}
const optionalString = optional(z.string().min(1));

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    // Env vars are always strings; `coerce` turns "4000" into the number 4000.
    PORT: z.coerce.number().int().positive().default(4000),
    // How many proxies sit in front of the API and append to X-Forwarded-For. 0 locally; 4 in
    // production, read from the real request logs: Vercel's /api rewrite, Cloudflare, Render's
    // load balancer and a proxy inside Render's container. Express then reads the visitor's real
    // IP for rate limits. Too low and every visitor looks like a proxy; too high lets a client
    // fake its IP by sending its own X-Forwarded-For.
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
    // Optional: defaults to `info` (and `silent` in tests). `debug` shows more, `warn` shows less.
    LOG_LEVEL: optional(z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])),

    // Optional, comma-separated: the public demo logins (their password is in the README). They skip
    // the per-account login lock (guessing a published password protects nothing, and anyone could
    // otherwise lock a recruiter out for 15 minutes), and they can't change what visitors see
    // (middleware/block-demo-accounts.ts). Never list the admin here.
    DEMO_ACCOUNT_EMAILS: z
      .string()
      .default('')
      .transform(
        (value) =>
          new Set(
            value
              .split(',')
              .map((email) => email.trim().toLowerCase())
              .filter(Boolean),
          ),
      ),

    // Required, no default: if missing, crash at startup instead of failing quietly later.
    FRONTEND_URL: z.url({ protocol: /^https?$/ }).transform((value) => new URL(value).origin),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),

    // Signs access tokens. Anyone who knows it can forge a login, so it must be long and random.
    // Generate one with: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
    JWT_ACCESS_SECRET: z.string().min(32, 'must be at least 32 characters'),
    ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().positive().default(15),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),

    // Optional: without them the app runs, and photo uploads answer 503 "not configured".
    // Found in the Cloudinary console: cloud name on the Dashboard, key + secret under Settings → API Keys.
    CLOUDINARY_CLOUD_NAME: optionalString,
    CLOUDINARY_API_KEY: optionalString,
    CLOUDINARY_API_SECRET: optionalString,

    // Optional: without it the app runs, and "Pay with Khalti" answers 503 "not configured".
    // Sandbox key: test-admin.khalti.com (sign up as a test merchant) → Keys → live secret key.
    // Server-only: whoever has it can initiate and look up payments as us.
    KHALTI_SECRET_KEY: optionalString,
    // Sandbox by default. Production is https://khalti.com/api/v2 (docs.khalti.com, Web Checkout).
    KHALTI_BASE_URL: z
      .url({ protocol: /^https$/ })
      .default('https://dev.khalti.com/api/v2')
      .transform((value) => value.replace(/\/+$/, '')),

    // Optional: a real SMTP server (Mailtrap, Resend SMTP, Gmail…). Leave all four empty and the app
    // sends through a throwaway Ethereal inbox in development (preview links in the API log), and
    // through a no-op JSON transport in tests. Nothing is ever sent for real without these.
    SMTP_HOST: optionalString,
    SMTP_PORT: optional(z.coerce.number().int().positive()),
    SMTP_USER: optionalString,
    SMTP_PASS: optionalString,
    // The sender people see. Most real providers only accept a domain you have verified.
    MAIL_FROM: z.string().min(1).default('KhelSlot <no-reply@khelslot.test>'),
  })
  // Half a config is a typo, not a choice: crash at startup instead of failing at the first upload.
  .refine(
    (vars) => {
      const cloudinaryVars = [
        vars.CLOUDINARY_CLOUD_NAME,
        vars.CLOUDINARY_API_KEY,
        vars.CLOUDINARY_API_SECRET,
      ];
      const setCount = cloudinaryVars.filter((value) => value !== undefined).length;
      return setCount === 0 || setCount === 3;
    },
    { message: 'set all three CLOUDINARY_* variables, or none', path: ['CLOUDINARY_API_SECRET'] },
  )
  .refine(
    (vars) => {
      const smtpVars = [vars.SMTP_HOST, vars.SMTP_PORT, vars.SMTP_USER, vars.SMTP_PASS];
      const setCount = smtpVars.filter((value) => value !== undefined).length;
      return setCount === 0 || setCount === 4;
    },
    { message: 'set all four SMTP_* variables, or none', path: ['SMTP_PASS'] },
  );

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
