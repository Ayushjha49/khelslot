# KhelSlot

**Book a futsal court in Kathmandu in under a minute.** Live slot availability, a 10-minute hold while
you pay with Khalti, and a dashboard for venue owners to run their courts.

[![CI](https://github.com/Ayushjha49/khelslot/actions/workflows/ci.yml/badge.svg)](https://github.com/Ayushjha49/khelslot/actions/workflows/ci.yml)

**Live demo: https://khelslot.vercel.app**

> The API runs on a free hosting plan that sleeps after 15 idle minutes. If the site says
> "Waking up the server", give it up to a minute. After that it's fast.

![Home page: search by area and date, top rated courts](docs/screenshots/home.jpg)

## Try it

| Role | Email | Password |
|---|---|---|
| Player | `sita@example.com` | `khelslot123` |
| Venue owner | `ramesh@example.com` | `khelslot123` |

Admin demo available on request.

**Paying is sandbox only: no real money moves.** On Khalti's test page, use Khalti ID `9800000000`
(any of `9800000000`–`9800000005` works), MPIN `1111` and OTP `987654`.

A walkthrough:
1. Log in as the player, open a venue and pick a free slot. It's held for you for 10 minutes.
2. Pay with Khalti (sandbox). You come back to a confirmed booking.
3. Open the same venue in a second window: the slot you took turned "Booked" without a reload.
4. Log in as the owner to see the booking on the calendar, the revenue on the dashboard, and to add a
   walk-in or block a slot.

The demo data resets every night, so feel free to click around. These two accounts are shared by everyone, so
they can't change what other visitors see: editing venue and court details, uploading photos and writing
reviews are disabled on them. Booking, paying and the owner's calendar, walk-ins, blocks and prices all work.

## Features

**Players**
- Browse and search venues by area and price, and sort them by rating. Each venue page has photos, reviews and
  a map link.
- See a court's slots for the next 14 days, with peak-hour prices, updated live.
- Hold a slot, pay with Khalti, cancel up to 6 hours before, and review the venue after playing.

**Venue owners**
- Register a venue, add courts, and set opening hours and prices per weekday (including peak hours).
  Photos upload straight from the browser to Cloudinary.
- See bookings on a day or week calendar, add walk-ins, block slots for maintenance, and mark no-shows.
- A dashboard with revenue, occupancy and the busiest hours, plus live alerts when a booking is paid.

**Admins**
- Approve or reject new venues (with a reason that is emailed to the owner), and deactivate users.
- Moderate reviews, and track the refunds owed for payments that arrived too late.

**Everyone:** light and dark theme, works on phones, keyboard and screen-reader friendly
(Lighthouse accessibility 100).

| | |
|---|---|
| ![Venue page in dark mode with photos and the slot grid](docs/screenshots/venue-dark.jpg) | ![Owner dashboard with revenue and busiest hours](docs/screenshots/owner-dashboard.jpg) |
| ![Owner calendar, day view](docs/screenshots/owner-calendar.jpg) | ![Venue page on a phone](docs/screenshots/phone-venue.jpg) |

## Tech stack

| | |
|---|---|
| Frontend | React 19, Vite, TypeScript, React Router, TanStack Query, Tailwind CSS 4, React Hook Form + Zod, Recharts |
| Backend | Node.js 22, Express 5, TypeScript, Zod, Socket.io, node-cron, Nodemailer, pino |
| Database | PostgreSQL 16 with Prisma 7 |
| Auth | JWT access token (in memory) + rotating refresh token in an httpOnly cookie, bcrypt |
| Payments and images | Khalti ePayment (sandbox), Cloudinary signed uploads |
| Security | helmet, CORS locked to the frontend, rate limits per IP and per user |
| Testing and CI | Vitest + Supertest against a real Postgres, GitHub Actions |
| Hosting | Vercel (frontend), Render (API), Neon (Postgres) |

## Architecture

```mermaid
flowchart LR
  B[Browser] -->|pages + /api/*| V[Vercel<br/>static React app]
  V -->|/api/* rewrite| R[Render<br/>Express API + cron jobs]
  B <-->|WebSocket| S[Socket.io<br/>same Render server]
  R --> N[(Neon<br/>PostgreSQL)]
  R -->|initiate + verify| K[Khalti sandbox]
  B -->|signed upload| C[Cloudinary]
  B -->|pays on| K
```

- **One origin for the browser.** The app and its API both live on `khelslot.vercel.app`. Vercel
  forwards `/api/*` to Render, so the login cookie is first-party (see "Technical challenges").
- **Layers on the backend:** routes → controller (HTTP only) → service (business rules) → Prisma. Each feature is a
  module (`auth`, `venues`, `courts`, `slots`, `bookings`, `payments`, `reviews`, `admin`…) with its tests next to it.
- **Background jobs** run in the API process: expire unpaid holds, re-check unverified payments, send
  reminders, and mark played bookings completed. Each one is idempotent, so a late or repeated run is harmless.

## Technical challenges

**1. Two players, one slot, the same millisecond.** "Check if free, then insert" has a gap where both
checks pass. The database closes it instead: a PostgreSQL **exclusion constraint** (`btree_gist`) forbids
two live bookings (`PENDING` or `CONFIRMED`) on the same court whose time ranges overlap. The loser of the race gets
a clean `409 SLOT_TAKEN`. Inside the booking transaction, the player row and then the court row are
locked, always in that order. That makes the "max 2 holds" rule race-free and avoids deadlocks. A test fires 10
simultaneous holds at one slot and expects exactly one to win. `npm run demo:race` shows the double
booking happening without the constraint.

**2. Nepal is UTC+05:45.** Every timestamp is stored in UTC (`timestamptz`). Conversion happens only at the
edges, in one helper (`backend/src/lib/time.ts`): turning opening hours into slots, and formatting for display.
Slots aren't stored at all. They are computed from opening hours, pricing rules, bookings and blocks, so a
price change can never leave stale slot rows behind. Opening hours are validated so each day divides into
whole slots and each price starts on a slot boundary.

**3. Never trust a payment redirect.** After paying, Khalti sends the player back with query parameters, and anyone
can type those. The server ignores them and asks Khalti's lookup API itself. It confirms the booking only when the
status is `Completed` and the amount matches **exactly** (money is always integer paisa). Verification is
idempotent: a payment row lock makes a double callback do nothing. A payment that arrives after the hold expired
still confirms the booking if the slot is free. If the slot is gone, the payment is flagged for refund. A cron job
re-checks payments nobody came back for.

**4. Live slots without stale state.** Socket.io rooms are per court and per day. A change emits
`slot:updated` only **after** the transaction commits. The event carries no data: clients just refetch, so a
missed or reordered event can never show a wrong slot. Owner alerts go to a venue room that only that venue's
owner may join.

**5. Login cookies across two hosts.** The access token lives only in memory (an XSS can't read it from
storage). A rotating refresh token sits in an `httpOnly` cookie, and reusing an old one revokes every
session. With the frontend on Vercel and the API on Render, that cookie would be third-party, and Safari and iOS
block those. So Vercel proxies `/api` and the cookie stays `SameSite=Lax`, first-party, on every browser. Behind
two proxies, Express's `trust proxy` hop count lets rate limits see the visitor's real IP.

## Run it locally

Requirements: Node 22+ and Docker.

```bash
docker compose up -d                 # Postgres on localhost:5433

cd backend
cp .env.example .env                 # then set JWT_ACCESS_SECRET to a long random string
npm install
npm run db:migrate                   # create tables + generate the Prisma client
npm run db:seed                      # demo data (all demo users: password khelslot123)
npm run dev                          # API on http://localhost:4000

cd ../frontend
cp .env.example .env
npm install
npm run dev                          # app on http://localhost:5173
```

Khalti, Cloudinary and SMTP are optional. Without their keys, the app runs and those features answer
"not configured". In development, emails go to a throwaway Ethereal inbox whose preview links appear in the API log.

**Tests** run against a separate `khelslot_test` database:

```bash
cd backend
npm run test:db:setup                # once, and after each new migration
npm test                             # or: npm run test:coverage
```

CI runs lint, typecheck, the full API test suite (with a Postgres service) and the frontend build on every
push and pull request.

## Resetting the demo

The seed wipes everything and rebuilds the demo around today's date. It refuses to touch any database
except a local one unless you ask explicitly:

- **Locally:** `cd backend && npm run db:seed`
- **Live demo:** in GitHub, go to Actions → "Reset demo data" → Run workflow. It also runs every night at 03:00
  Kathmandu time. It uses the `DEMO_DATABASE_URL` and `SEED_ADMIN_PASSWORD` repository secrets and runs
  `npm run db:seed:demo` (migrations first, then the confirmed seed).

## Data model

```mermaid
erDiagram
  User ||--o{ Venue : "owns"
  User ||--o{ Booking : "books (null for walk-ins)"
  User ||--o{ Review : "writes"
  User ||--o{ RefreshToken : "has"
  Venue ||--o{ Court : "has"
  Venue ||--o{ Review : "receives"
  Court ||--o{ OperatingHours : "opens"
  Court ||--o{ PricingRule : "priced by"
  Court ||--o{ Booking : "booked as"
  Court ||--o{ Block : "blocked by"
  Booking ||--o{ Payment : "paid via"
  Booking ||--o| Review : "reviewed in"
```

- **Money** is integer paisa (Rs. 1,500 = `150000`); never floats.
- **Bookings** go `PENDING` (a 10-minute hold) → `CONFIRMED` (paid) → `COMPLETED` or `NO_SHOW`, or end as
  `CANCELLED` / `EXPIRED`.

## Project structure

```
backend/   Express API: src/modules/<feature>/ (routes, controller, service, schema, tests),
           src/lib (time, Khalti, socket, mailer), src/jobs (cron), prisma/ (schema, migrations, seed)
frontend/  React app: src/pages, src/features/<feature>, src/components, src/hooks, src/api
docs/      CONVENTIONS.md (coding conventions), screenshots
```

## Credits

The venues, people and bookings are fictional demo data. Venue photos are stock photos from
[Pexels](https://www.pexels.com) (see `frontend/public/demo-venues/CREDITS.md`).
