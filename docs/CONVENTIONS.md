# Project conventions

How KhelSlot is structured and the rules the code follows.

## Tech stack

| Layer | Choice |
|---|---|
| Language | **TypeScript** everywhere (strict mode) |
| Frontend | **React + Vite**, **React Router**, **TanStack Query** (server state), **Tailwind CSS**, **React Hook Form + Zod** (`@hookform/resolvers`), **axios** |
| Backend | **Node.js + Express**, **cors**, **cookie-parser**, **express-rate-limit**, **helmet** |
| Logging | **pino** + **pino-http** (JSON logs with request ids; **pino-pretty** in dev) |
| Database | **PostgreSQL** with **Prisma ORM** |
| Validation | **Zod** (shared schemas where sensible) |
| Auth | JWT access token (short-lived, **jsonwebtoken**) + refresh token in **httpOnly cookie**, passwords hashed with **bcrypt** |
| Real-time | **Socket.io** |
| Payments | **Khalti ePayment (sandbox)**, eSewa optional later |
| Images | **Cloudinary**: signed direct uploads from the browser; the `cloudinary` SDK only signs |
| Email | **Nodemailer** (Ethereal/Mailtrap in dev) or **Resend** |
| Jobs | **node-cron** (hold expiry, reminders) |
| Charts | **Recharts** (owner dashboard only, lazy-loaded) |
| Testing | **Vitest** (unit), **Supertest** (API integration), **@vitest/coverage-v8** (coverage), Lighthouse via `npx` (audits) |
| Local DB | **Docker Compose** running Postgres |
| Deploy | Frontend → Vercel (`/api` rewritten to the API, `frontend/vercel.json`), Backend → Render (free), DB → Neon Postgres (direct connection); CI and the nightly demo reset on GitHub Actions |

## Repository structure

```
khelslot/
├── docs/                 # project documentation (this file)
├── docker-compose.yml    # local Postgres
├── frontend/             # React + Vite app
│   └── src/
│       ├── api/          # axios instance + API functions
│       ├── components/   # reusable UI components
│       ├── features/     # feature folders (auth, venues, booking, owner, admin)
│       ├── hooks/
│       ├── pages/
│       ├── lib/          # utils (date/time, money formatting)
│       └── routes/
└── backend/              # Express API
    ├── prisma/           # schema.prisma, migrations, seed.ts
    └── src/
        ├── config/       # env loading + validation
        ├── modules/      # one folder per feature: auth, venues, courts, slots, bookings, payments, reviews, admin
        │   └── <module>/ # <module>.routes.ts, .controller.ts, .service.ts, .schema.ts, .test.ts
        ├── middleware/   # auth, role guard, validate, error handler, rate limit
        ├── lib/          # prisma client, logger, socket, mailer, time
        ├── jobs/         # cron jobs
        └── app.ts / server.ts
```

**Layering rule (backend):** routes → controller (HTTP only) → service (business logic) → Prisma.
Controllers never call Prisma directly. Services never touch `req`/`res`.

## Coding conventions

- TypeScript strict; no `any` unless explained in a comment.
- Validate **every** request body/query/params with Zod via a `validate` middleware.
- **Ownership checks live in services**: `getOwned<Resource>OrThrow(id, userId)` (404 if missing, 403 if someone else's), called first by every write.
- A central error handler and a custom `AppError(statusCode, message, code)` class. Services throw `AppError`; no `try/catch`
  in controllers. No async wrapper needed: Express 5 forwards rejected promises from async handlers to the error handler.
- API responses have a consistent shape: `{ success: true, data }` or `{ success: false, error: { code, message } }`.
- **Money is stored as integers in paisa** (Rs. 1500 = 150000). Never floats.
- **Time:** all timestamps are stored in UTC (`timestamptz`). The business timezone is **Asia/Kathmandu (UTC+05:45, no DST)**.
  Convert only at the edges (slot generation and display). All timezone logic lives in one helper file (`backend/src/lib/time.ts`).
- Secrets live in `.env` (never committed). Keep `.env.example` up to date.
- Small, readable functions with meaningful names (see [Naming](#naming)). Comments explain **why**, not what.
- **Design tokens:** colours and fonts are defined once, in `frontend/src/index.css` (`@theme`). Use the token
  classes (`bg-surface`, `text-muted`, `bg-accent`, `text-accent-ink`…), never raw colour classes (`emerald-600`,
  `slate-500`) or hex values. Lime (`accent`) is **only a fill** (primary button, selected slot/date/court) with
  `text-on-accent` on it (dark in both themes), never text on a light background; use `accent-ink` for accent-coloured
  text, and `text-on-ink` on an ink fill. Both themes use the same tokens: the dark values live in
  `:root[data-theme='dark']`, so a component never needs `dark:` variants.
- Commit messages follow Conventional Commits (`feat:`, `fix:`, `chore:`, `test:`, `docs:`).

## Naming

| What | Convention | Example |
|---|---|---|
| Folders | kebab-case, lowercase | `features/pricing-rules/` |
| Backend module files | `<feature>.<role>.ts`, kebab-case feature, plural for resources | `bookings.service.ts`, `pricing-rules.routes.ts` |
| Other non-component files (both apps) | kebab-case | `lib/date-time.ts`, `api/api-client.ts` |
| React components | PascalCase file = component name, one component per file | `VenueCard.tsx` → `export function VenueCard()` |
| Pages | PascalCase + `Page` suffix | `VenueDetailPage.tsx` |
| Hooks | camelCase, `use` prefix, file = hook name | `useSlots.ts` → `useSlots(courtId, date)` |
| Variables | camelCase; booleans start with `is/has/can/should` | `selectedDate`, `isPeakHour` |
| Units in names | suffix the unit; timestamps end in `At` | `pricePaisa`, `durationMinutes`, `startsAt` |
| Functions | camelCase, verb first | `getVenueBySlug()`, `calculateSlotPrice()` |
| Event handlers / props | `handle*` inside the component, `on*` as a prop | `handleSubmit`, `onSlotSelect` |
| Constants | UPPER_SNAKE_CASE (module-level, never reassigned) | `HOLD_DURATION_MINUTES = 10` |
| Types & interfaces | PascalCase, no `I` prefix | `type SlotStatus`, `interface Venue` |
| Zod schemas | camelCase + `Schema`; inferred type is PascalCase | `createBookingSchema` → `type CreateBookingInput` |
| Enums (Prisma/TS) | PascalCase name, UPPER_SNAKE values | `BookingStatus.CONFIRMED` |
| Prisma models & fields | PascalCase singular model, camelCase fields | `model PricingRule { courtId String }` |
| DB tables & columns | snake_case, plural tables, via `@@map` / `@map` | `pricing_rules.court_id` |
| API routes | `/api` prefix, plural kebab-case nouns, `:camelCase` params; non-CRUD action as a sub-path; the caller's own resources under `/api/me/` | `GET /api/courts/:courtId/slots`, `POST /api/bookings/:id/cancel`, `GET /api/me/venues` |
| Controller functions | `handle` + action, so they never clash with the service function they call | `handleCreateVenue` → `createVenue()` |
| Query params & JSON keys | camelCase | `?minPrice=120000`, `{ "startsAt": "..." }` |
| Socket.io events | server → client: `entity:pastTenseAction`; client → server commands: `entity:verb`; rooms `entity:<id>[:<more>]` | `slot:updated`, `court:join`, room `court:<courtId>:<date>` |
| Env vars | UPPER_SNAKE_CASE; frontend ones need the `VITE_` prefix | `DATABASE_URL`, `VITE_API_URL` |
| Tests | file under test + `.test.ts`, next to it | `slots.service.test.ts` |
| Git branches | `<type>/<short-kebab-description>`, type = Conventional Commit type | `feat/stage-2-auth`, `fix/slot-timezone` |

## Domain glossary

- **Venue**: a futsal business (e.g. "Baneshwor Futsal"), owned by one owner, can have multiple courts.
- **Court**: a single playable pitch inside a venue.
- **Operating hours**: per-court open/close times for each weekday.
- **Slot**: a bookable time window (default 60 min) generated from operating hours. Slots are **computed**, not stored.
- **Pricing rule**: price per slot; may differ for peak hours/weekends.
- **Hold**: a temporary `PENDING` booking (10 minutes) while the player pays. Expires automatically.
- **Booking**: `PENDING` → `CONFIRMED` (paid) → `COMPLETED`, or `CANCELLED` / `EXPIRED`.
- **Block**: an owner-created unavailable period (maintenance, private event).

## Useful commands

```bash
# docker (Postgres runs on host port 5433, so it doesn't clash with a local Postgres on 5432)
docker compose up -d                 # start Postgres in the background
docker compose ps                    # is it running and "healthy"?
docker compose logs -f db            # follow Postgres logs (Ctrl+C to stop watching)
docker compose stop                  # pause the container (data kept)
docker compose down                  # remove the container (data kept in the volume)
docker compose down -v               # remove the container AND the volume (wipes the DB)
docker compose exec db psql -U khelslot -d khelslot   # SQL shell (\dt = list tables, \q = quit)

# database (Prisma 7: config in backend/prisma.config.ts, client generated into backend/src/generated/)
cd backend && npm run db:migrate      # create/apply migrations + regenerate client (Prisma 7 no longer generates on migrate)
cd backend && npx prisma migrate dev --name <name> && npm run db:generate   # same, naming the migration (`npm run db:migrate -- --name x` would pass --name to generate)
cd backend && npm run db:generate     # regenerate client only (after pulling schema changes)
cd backend && npm run db:seed         # wipe + reseed demo data (idempotent; password for all demo users: khelslot123)
cd backend && npm run db:reset        # drop everything, re-apply migrations, regenerate, reseed
cd backend && npm run db:studio       # browse DB in the browser

# dev (copy .env.example → .env in each folder first)
cd backend && npm run dev            # API on http://localhost:4000
cd frontend && npm run dev           # app on http://localhost:5173

# code quality (run in either folder)
npm run lint                         # ESLint
npm run format                       # Prettier (rewrites files)
npm run typecheck                    # TypeScript, no output files

# tests (Postgres must be running; tests use the separate khelslot_test DB from backend/.env.test, wiped per test)
cd backend && npm run test:db:setup   # once, and after every new migration: create khelslot_test + apply migrations
cd backend && npm test                # run all tests once
cd backend && npm run test:coverage   # same, plus a coverage report (open backend/coverage/index.html)
cd backend && npm run test:watch      # re-run tests on file changes
cd backend && npm run demo:race       # show the double-booking race on a scratch table, with and without the constraint

# production (live: https://khelslot.vercel.app, API https://khelslot.onrender.com)
cd backend && npm run db:seed:demo    # migrate + wipe/reseed a REMOTE demo DB (needs DATABASE_URL; the seed refuses non-local DBs without it)
gh workflow run reset-demo.yml        # same, from GitHub Actions (repo secrets DEMO_DATABASE_URL, SEED_ADMIN_PASSWORD); also runs nightly 03:00 Kathmandu
gh run list --limit 5                 # recent CI / reset runs; `gh run view <id> --log-failed` for a failure
```
