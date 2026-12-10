# KhelSlot

Book futsal courts in Nepal: live slot availability, online payment with Khalti, and a dashboard for venue owners.

> 🚧 Work in progress.

## Demo accounts

Created by the seed (`npm run db:seed` in `backend/`). **Password for all of them: `khelslot123`**

| Role | Email | Notes |
|---|---|---|
| Admin | `admin@example.com` | approves venues |
| Owner | `ramesh@example.com` | Baneshwor Futsal Arena + Budhanilkantha Futsal Park (pending approval) |
| Owner | `sunita@example.com` | Jhamsikhel Futsal Hub |
| Owner | `bikash@example.com` | Suryabinayak Sports Ground, Kalanki Kick-Off Futsal |
| Player | `sita@example.com` | has past and upcoming bookings |

Nine more players exist (`aarav@`, `pooja@`, `suraj@`, `anisha@`, `kiran@`, `nisha@`, `rohan@`, `prerana@`, `manish@example.com`).

Seed bookings are placed relative to the day you run the seed, so the demo always shows past and upcoming bookings.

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

- **Slots are computed, not stored**: from opening hours, pricing rules, bookings and blocks.
- **Money** is stored as integer paisa (Rs. 1500 = `150000`).
- **Time** is stored in UTC; the business runs on Asia/Kathmandu (UTC+05:45).

## Tech stack

React + Vite, TanStack Query, Tailwind · Node.js + Express · PostgreSQL + Prisma · TypeScript everywhere.

## Local setup

Requirements: Node 22+, Docker.

```bash
docker compose up -d                          # Postgres on localhost:5433
cd backend
cp .env.example .env                          # then set JWT_ACCESS_SECRET to a long random string
npm install
npm run db:migrate                            # create tables + generate Prisma Client
npm run db:seed                               # demo data
npm run dev                                   # API on http://localhost:4000
npm run test:db:setup && npm test             # optional: run the API tests

cd ../frontend
cp .env.example .env
npm install
npm run dev                                   # app on http://localhost:5173
```
