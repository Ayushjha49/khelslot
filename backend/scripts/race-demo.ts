/**
 * Shows why "check, then insert" can't prevent double bookings, and how the exclusion constraint does.
 * Run: npm run demo:race   (needs Docker Postgres up and migrations applied, for btree_gist)
 *
 * It works on its own scratch table, `race_demo_bookings`, created and dropped by this script,
 * so your real bookings are never touched.
 *
 * Round 1, no constraint: 10 "players" at once each run
 *     SELECT count(*) … overlapping   → 0, the slot looks free
 *     (a short pause: the gap a real server has between two queries, made wider so it shows every time)
 *     INSERT …                        → all 10 succeed: the slot is booked 10 times
 * Every SELECT ran before any INSERT committed, so every check said "free". Checking harder
 * doesn't help: the gap between the check and the write is the problem.
 *
 * Round 2, same code plus the EXCLUDE constraint: Postgres checks the overlap AT the INSERT,
 * under its own locking. One INSERT wins; the other 9 fail, with SQLSTATE 23P01 (exclusion
 * violation) or sometimes 40P01 (deadlock: two conflicting inserts waited for each other and
 * Postgres aborted one). Either way exactly one row exists.
 */
import pg from 'pg';

const PLAYERS = 10;
const GAP_SECONDS = 0.05;
const SLOT = { courtId: 1, startsAt: '2030-01-01T12:15:00Z', endsAt: '2030-01-01T13:15:00Z' };

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: PLAYERS });

/** One player's naive booking attempt. Returns what happened to them. */
async function naiveBook(): Promise<string> {
  const client = await pool.connect();
  try {
    const { rows } = await client.query<{ count: string }>(
      `SELECT count(*) FROM race_demo_bookings
        WHERE court_id = $1 AND starts_at < $3 AND ends_at > $2`,
      [SLOT.courtId, SLOT.startsAt, SLOT.endsAt],
    );
    if (Number(rows[0]!.count) > 0) return 'saw it taken';

    await client.query('SELECT pg_sleep($1)', [GAP_SECONDS]);
    await client.query(
      'INSERT INTO race_demo_bookings (court_id, starts_at, ends_at) VALUES ($1, $2, $3)',
      [SLOT.courtId, SLOT.startsAt, SLOT.endsAt],
    );
    return 'booked';
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === '23P01') return 'rejected by the constraint (23P01 exclusion_violation)';
    // Two conflicting INSERTs can each wait for the other's uncommitted row; Postgres's deadlock
    // detector then aborts one of them. Still refused, just via a different error code.
    if (code === '40P01') return 'aborted by the deadlock detector (40P01), also refused';
    throw error;
  } finally {
    client.release();
  }
}

async function round(title: string): Promise<void> {
  await pool.query('TRUNCATE race_demo_bookings');
  const outcomes = await Promise.all(Array.from({ length: PLAYERS }, naiveBook));
  const { rows } = await pool.query<{ count: string }>('SELECT count(*) FROM race_demo_bookings');

  const tally = new Map<string, number>();
  for (const outcome of outcomes) tally.set(outcome, (tally.get(outcome) ?? 0) + 1);

  console.log(`\n${title}`);
  for (const [outcome, count] of tally) console.log(`  ${count} × ${outcome}`);
  console.log(`  → rows for the same court and hour: ${rows[0]!.count}`);
}

try {
  await pool.query('DROP TABLE IF EXISTS race_demo_bookings');
  await pool.query(`CREATE TABLE race_demo_bookings (
    id serial PRIMARY KEY,
    court_id int NOT NULL,
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL
  )`);

  await round(`Round 1: ${PLAYERS} players, check-then-insert, NO constraint`);

  // Empty first: Postgres refuses to add the constraint while the 10 clashing rows exist.
  // (Same reason the real migration could only go in because the seed data had no overlaps.)
  await pool.query('TRUNCATE race_demo_bookings');
  await pool.query(`ALTER TABLE race_demo_bookings ADD CONSTRAINT race_demo_no_overlap
    EXCLUDE USING gist (court_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)`);

  await round(`Round 2: same code, WITH the exclusion constraint`);
} finally {
  await pool.query('DROP TABLE IF EXISTS race_demo_bookings');
  await pool.end();
}
