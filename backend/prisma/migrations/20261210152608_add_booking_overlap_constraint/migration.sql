-- Double-booking prevention, enforced by the database itself (docs/CONVENTIONS.md).
--
-- Prisma's schema language can't express an exclusion constraint, so this migration is raw SQL.
-- Prisma Migrate leaves constraints it doesn't model alone: later `migrate dev` runs won't drop it.

-- btree_gist lets a GiST index compare plain values with `=` (here: court_id), so one index can
-- combine "same court" (equality) with "overlapping time" (range &&).
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- A booking must end after it starts. Without this, tstzrange() would raise a less clear error.
ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_ends_after_starts" CHECK ("ends_at" > "starts_at");

-- No two live bookings on the same court may overlap in time.
--   court_id WITH =                              → same court
--   tstzrange(starts_at, ends_at, '[)') WITH &&  → time ranges overlap; '[)' = half-open, so
--                                                  17:00–18:00 and 18:00–19:00 only touch
--   WHERE (status IN ('PENDING', 'CONFIRMED'))   → only live bookings count: cancelled and expired
--                                                  ones never block a slot
-- When a concurrent INSERT would break this, Postgres makes it wait for the other transaction and
-- then fails it with SQLSTATE 23P01 (exclusion_violation). The API turns that into 409 SLOT_TAKEN.
ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_no_overlap"
  EXCLUDE USING gist (
    "court_id" WITH =,
    tstzrange("starts_at", "ends_at", '[)') WITH &&
  )
  WHERE ("status" IN ('PENDING', 'CONFIRMED'));
