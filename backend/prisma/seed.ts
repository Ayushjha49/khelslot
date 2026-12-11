/**
 * Demo data so the app never looks empty. Run with `npm run db:seed`.
 *
 * - Idempotent: wipes every table, then inserts, so running it twice gives the same result.
 * - Atomic: everything happens in one transaction, so a failure leaves the old data untouched.
 * - Deterministic: no randomness. Dates are relative to "today in Kathmandu", so the demo
 *   always has past AND upcoming bookings, whenever you run it.
 * - Safe: it refuses to wipe anything but a local database unless SEED_CONFIRM=reset-demo is set
 *   (`npm run db:seed:demo` sets it; the "Reset demo data" GitHub workflow uses that).
 * - Private admin: with SEED_ADMIN_PASSWORD set (the live demo), only the admin gets that password,
 *   so the public demo password can't open the admin area.
 */
import bcrypt from 'bcrypt';
import { PrismaPg } from '@prisma/adapter-pg';

import { env } from '../src/config/env.js';
import {
  BookingSource,
  BookingStatus,
  CourtType,
  PaymentStatus,
  PrismaClient,
  Role,
  VenueStatus,
  type Prisma,
} from '../src/generated/prisma/client.js';
import { addDays, getKathmanduDate, kathmanduDateTimeToUtc } from '../src/lib/time.js';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });

// Every demo account uses this password (documented in README.md), except the admin when
// SEED_ADMIN_PASSWORD is set. Read from process.env directly: seed-only settings, not app config.
const DEMO_PASSWORD = 'khelslot123';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || DEMO_PASSWORD;
const RESET_CONFIRMATION = 'reset-demo';
const LOCAL_DB_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const BCRYPT_ROUNDS = 10;

const OPEN_MINUTE = 6 * 60; // 06:00
const CLOSE_MINUTE = 22 * 60; // 22:00
const PEAK_START_MINUTE = 17 * 60; // 17:00, after office
const PEAK_END_MINUTE = 21 * 60; // 21:00
const SLOT_MINUTES = 60;
const HOLD_DURATION_MINUTES = 10;
const MS_PER_MINUTE = 60_000;

const toPaisa = (rupees: number) => rupees * 100;

// ─── Static demo data ────────────────────────────────────────────────────────

const OWNERS = [
  { key: 'ramesh', name: 'Ramesh Shrestha', email: 'ramesh@example.com', phone: '9841000001' },
  { key: 'sunita', name: 'Sunita Maharjan', email: 'sunita@example.com', phone: '9841000002' },
  { key: 'bikash', name: 'Bikash Thapa', email: 'bikash@example.com', phone: '9841000003' },
] as const;

const PLAYERS = [
  { name: 'Sita Karki', email: 'sita@example.com', phone: '9801000001' },
  { name: 'Aarav Adhikari', email: 'aarav@example.com', phone: '9801000002' },
  { name: 'Pooja Gurung', email: 'pooja@example.com', phone: '9801000003' },
  { name: 'Suraj Tamang', email: 'suraj@example.com', phone: '9801000004' },
  { name: 'Anisha Rai', email: 'anisha@example.com', phone: '9801000005' },
  { name: 'Kiran Bhandari', email: 'kiran@example.com', phone: '9801000006' },
  { name: 'Nisha Poudel', email: 'nisha@example.com', phone: '9801000007' },
  { name: 'Rohan Basnet', email: 'rohan@example.com', phone: '9801000008' },
  { name: 'Prerana Joshi', email: 'prerana@example.com', phone: '9801000009' },
  { name: 'Manish Lama', email: 'manish@example.com', phone: '9801000010' },
] as const;

type CourtSeed = { key: string; name: string; type: CourtType; surface: string };

type VenueSeed = {
  ownerKey: (typeof OWNERS)[number]['key'];
  name: string;
  slug: string;
  description: string;
  area: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  phone: string;
  amenities: string[];
  status: VenueStatus;
  rejectionReason?: string;
  /** Files in frontend/public/demo-venues/ (stock photos, see CREDITS.md there). */
  photos: string[];
  normalPriceRupees: number;
  peakPriceRupees: number;
  courts: CourtSeed[];
};

const VENUES: VenueSeed[] = [
  {
    ownerKey: 'ramesh',
    name: 'Baneshwor Futsal Arena',
    slug: 'baneshwor-futsal-arena',
    photos: ['baneshwor-1.jpg', 'baneshwor-2.jpg'],
    description:
      'Two floodlit courts close to the main Baneshwor chowk. Popular for after-office games.',
    area: 'Baneshwor',
    city: 'Kathmandu',
    address: 'New Baneshwor, Kathmandu',
    lat: 27.6915,
    lng: 85.342,
    phone: '014780001',
    amenities: ['Parking', 'Changing room', 'Drinking water', 'Floodlights', 'Cafeteria'],
    status: VenueStatus.APPROVED,
    normalPriceRupees: 1500,
    peakPriceRupees: 1800,
    courts: [
      {
        key: 'baneshwor-a',
        name: 'Court A',
        type: CourtType.FIVE_A_SIDE,
        surface: 'Artificial turf',
      },
      {
        key: 'baneshwor-b',
        name: 'Court B',
        type: CourtType.SEVEN_A_SIDE,
        surface: 'Artificial turf',
      },
    ],
  },
  {
    ownerKey: 'sunita',
    name: 'Jhamsikhel Futsal Hub',
    slug: 'jhamsikhel-futsal-hub',
    photos: ['jhamsikhel-1.jpg', 'jhamsikhel-2.jpg'],
    description: 'A cosy rooftop court in Jhamsikhel with a small café for after the match.',
    area: 'Lalitpur',
    city: 'Lalitpur',
    address: 'Jhamsikhel, Lalitpur',
    lat: 27.679,
    lng: 85.308,
    phone: '015520002',
    amenities: ['Changing room', 'Drinking water', 'Floodlights', 'Cafeteria'],
    status: VenueStatus.APPROVED,
    normalPriceRupees: 1400,
    peakPriceRupees: 1700,
    courts: [
      {
        key: 'jhamsikhel-a',
        name: 'Court A',
        type: CourtType.FIVE_A_SIDE,
        surface: 'Artificial turf',
      },
    ],
  },
  {
    ownerKey: 'bikash',
    name: 'Suryabinayak Sports Ground',
    slug: 'suryabinayak-sports-ground',
    photos: ['suryabinayak-1.jpg', 'suryabinayak-2.jpg'],
    description: 'Spacious two-court ground on the Araniko Highway with plenty of parking.',
    area: 'Bhaktapur',
    city: 'Bhaktapur',
    address: 'Suryabinayak, Bhaktapur',
    lat: 27.664,
    lng: 85.428,
    phone: '016610003',
    amenities: ['Parking', 'Changing room', 'Shower', 'Drinking water', 'Floodlights'],
    status: VenueStatus.APPROVED,
    normalPriceRupees: 1200,
    peakPriceRupees: 1600,
    courts: [
      {
        key: 'suryabinayak-a',
        name: 'Court 1',
        type: CourtType.FIVE_A_SIDE,
        surface: 'Artificial turf',
      },
      {
        key: 'suryabinayak-b',
        name: 'Court 2',
        type: CourtType.SEVEN_A_SIDE,
        surface: 'Natural grass',
      },
    ],
  },
  {
    ownerKey: 'bikash',
    name: 'Kalanki Kick-Off Futsal',
    slug: 'kalanki-kick-off-futsal',
    photos: ['kalanki-1.jpg'],
    description: 'Indoor court near the Kalanki ring road junction, playable in any weather.',
    area: 'Kalanki',
    city: 'Kathmandu',
    address: 'Kalanki, Kathmandu',
    lat: 27.6935,
    lng: 85.281,
    phone: '014270004',
    amenities: ['Parking', 'Changing room', 'Drinking water', 'Indoor'],
    status: VenueStatus.APPROVED,
    normalPriceRupees: 1300,
    peakPriceRupees: 1600,
    courts: [
      {
        key: 'kalanki-a',
        name: 'Court A',
        type: CourtType.FIVE_A_SIDE,
        surface: 'Rubber flooring',
      },
    ],
  },
  {
    // Not yet approved by the admin: must never appear in public listings.
    ownerKey: 'ramesh',
    name: 'Budhanilkantha Futsal Park',
    slug: 'budhanilkantha-futsal-park',
    photos: ['budhanilkantha-1.jpg'],
    description: 'New court at the foot of Shivapuri hill. Opening soon.',
    area: 'Budhanilkantha',
    city: 'Kathmandu',
    address: 'Budhanilkantha, Kathmandu',
    lat: 27.765,
    lng: 85.365,
    phone: '014370005',
    amenities: ['Parking', 'Drinking water'],
    status: VenueStatus.PENDING_APPROVAL,
    normalPriceRupees: 1200,
    peakPriceRupees: 1600,
    courts: [
      {
        key: 'budhanilkantha-a',
        name: 'Court A',
        type: CourtType.FIVE_A_SIDE,
        surface: 'Artificial turf',
      },
    ],
  },
  {
    // Rejected by the admin, with a reason the owner sees; the owner can fix it and resubmit.
    ownerKey: 'bikash',
    name: 'Chabahil Sports Hub',
    slug: 'chabahil-sports-hub',
    photos: [], // rejected for having no photos
    description: 'Futsal on the rooftop of the Chabahil sports complex, with city views.',
    area: 'Chabahil',
    city: 'Kathmandu',
    address: 'Chabahil Chowk, Kathmandu',
    lat: 27.7175,
    lng: 85.346,
    phone: '014470006',
    amenities: ['Floodlights'],
    status: VenueStatus.REJECTED,
    rejectionReason:
      'The address could not be verified and there are no photos. Please add photos of the court and the entrance.',
    normalPriceRupees: 1400,
    peakPriceRupees: 1700,
    courts: [
      {
        key: 'chabahil-a',
        name: 'Court A',
        type: CourtType.FIVE_A_SIDE,
        surface: 'Artificial turf',
      },
    ],
  },
];

// `player` is an index into PLAYERS; `walkIn` is a phone customer without an account.
// `status` only for the exceptions. Everything else is derived from the time (past → COMPLETED).
type BookingSeed = {
  courtKey: string;
  dayOffset: number; // days from today (Kathmandu); negative = past
  startHour: number;
  player?: number;
  walkIn?: { name: string; phone: string };
  status?:
    typeof BookingStatus.CANCELLED | typeof BookingStatus.EXPIRED | typeof BookingStatus.NO_SHOW;
  /** A CANCELLED booking that had been paid: its payment is owed back, or already refunded. */
  refund?: typeof PaymentStatus.REFUND_REQUIRED | typeof PaymentStatus.REFUNDED;
};

const BOOKINGS: BookingSeed[] = [
  // Past two weeks
  { courtKey: 'baneshwor-a', dayOffset: -14, startHour: 18, player: 0 },
  { courtKey: 'baneshwor-a', dayOffset: -12, startHour: 19, player: 1 },
  { courtKey: 'baneshwor-b', dayOffset: -10, startHour: 7, player: 2 },
  { courtKey: 'jhamsikhel-a', dayOffset: -9, startHour: 18, player: 3 },
  // Paid online, but the team never came: the owner marked it a no-show.
  {
    courtKey: 'baneshwor-a',
    dayOffset: -8,
    startHour: 20,
    player: 4,
    status: BookingStatus.NO_SHOW,
  },
  {
    courtKey: 'jhamsikhel-a',
    dayOffset: -7,
    startHour: 20,
    walkIn: { name: 'Nabin Shrestha', phone: '9851000001' },
  },
  { courtKey: 'suryabinayak-a', dayOffset: -6, startHour: 17, player: 4 },
  { courtKey: 'kalanki-a', dayOffset: -5, startHour: 18, player: 5 },
  { courtKey: 'baneshwor-a', dayOffset: -4, startHour: 18, player: 6 },
  {
    courtKey: 'baneshwor-b',
    dayOffset: -3,
    startHour: 19,
    player: 7,
    status: BookingStatus.CANCELLED,
    refund: PaymentStatus.REFUNDED,
  },
  {
    courtKey: 'suryabinayak-b',
    dayOffset: -3,
    startHour: 6,
    walkIn: { name: 'Prakash Gurung', phone: '9851000002' },
  },
  { courtKey: 'kalanki-a', dayOffset: -2, startHour: 19, player: 8 },
  {
    courtKey: 'jhamsikhel-a',
    dayOffset: -2,
    startHour: 18,
    player: 9,
    status: BookingStatus.EXPIRED,
  },
  { courtKey: 'baneshwor-a', dayOffset: -1, startHour: 20, player: 0 },
  { courtKey: 'suryabinayak-a', dayOffset: -1, startHour: 18, player: 1 },
  // Today (morning ones may already be over → COMPLETED)
  { courtKey: 'jhamsikhel-a', dayOffset: 0, startHour: 7, player: 4 },
  { courtKey: 'baneshwor-a', dayOffset: 0, startHour: 18, player: 2 },
  { courtKey: 'baneshwor-b', dayOffset: 0, startHour: 19, player: 3 },
  {
    courtKey: 'kalanki-a',
    dayOffset: 0,
    startHour: 20,
    walkIn: { name: 'Rajan Maharjan', phone: '9851000003' },
  },
  // Upcoming
  { courtKey: 'baneshwor-a', dayOffset: 1, startHour: 18, player: 5 },
  { courtKey: 'baneshwor-a', dayOffset: 1, startHour: 19, player: 6 },
  { courtKey: 'suryabinayak-a', dayOffset: 1, startHour: 17, player: 7 },
  { courtKey: 'jhamsikhel-a', dayOffset: 2, startHour: 18, player: 8 },
  { courtKey: 'kalanki-a', dayOffset: 2, startHour: 6, player: 9 },
  { courtKey: 'baneshwor-a', dayOffset: 3, startHour: 18, player: 0 },
  {
    courtKey: 'baneshwor-b',
    dayOffset: 3,
    startHour: 20,
    walkIn: { name: 'Suman Tamang', phone: '9851000004' },
  },
  { courtKey: 'suryabinayak-b', dayOffset: 4, startHour: 19, player: 1 },
  {
    courtKey: 'jhamsikhel-a',
    dayOffset: 5,
    startHour: 20,
    player: 2,
    status: BookingStatus.CANCELLED,
    refund: PaymentStatus.REFUND_REQUIRED, // shows up in the admin's refunds list
  },
  { courtKey: 'kalanki-a', dayOffset: 6, startHour: 18, player: 3 },
  { courtKey: 'baneshwor-a', dayOffset: 7, startHour: 19, player: 4 },
  { courtKey: 'suryabinayak-a', dayOffset: 9, startHour: 18, player: 5 },
];

const BLOCKS = [
  { courtKey: 'baneshwor-a', dayOffset: 3, startHour: 6, endHour: 9, reason: 'Turf maintenance' },
  {
    courtKey: 'suryabinayak-a',
    dayOffset: 5,
    startHour: 18,
    endHour: 21,
    reason: 'Private corporate event',
  },
];

const REVIEWS = [
  { rating: 5, comment: 'Great turf and the floodlights are really bright. Will book again!' },
  { rating: 4, comment: 'Good court, parking was a bit tight in the evening.' },
  { rating: 5, comment: 'Clean changing rooms and friendly staff.' },
  { rating: 4, comment: 'Nice place, the café is a bonus.' },
  {
    rating: 3,
    comment: 'Turf is getting worn near the goals, but okay overall.',
    ownerReply: 'Thanks for the honest feedback! New turf goes in at the end of the month.',
  },
  { rating: 5, comment: 'Best futsal in the area, easy online booking.' },
  { rating: 4, comment: 'Started on time, good ball provided.' },
  { rating: 5, comment: 'Perfect for our weekly office match.' },
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

function priceForSlot(venue: VenueSeed, startMinute: number): number {
  const isPeakHour = startMinute >= PEAK_START_MINUTE && startMinute < PEAK_END_MINUTE;
  return toPaisa(isPeakHour ? venue.peakPriceRupees : venue.normalPriceRupees);
}

function addMinutes(instant: Date, minutes: number): Date {
  return new Date(instant.getTime() + minutes * MS_PER_MINUTE);
}

// The database itself refuses overlapping live bookings (bookings_no_overlap), but checking here
// fails with a readable message naming the clash instead of a raw constraint error mid-seed.
function assertNoOverlaps(): void {
  const seen = new Set<string>();
  for (const booking of BOOKINGS.filter((b) => !b.status)) {
    const key = `${booking.courtKey}|${booking.dayOffset}|${booking.startHour}`;
    if (seen.has(key)) throw new Error(`Seed data double-books ${key}`);
    seen.add(key);
  }
  for (const block of BLOCKS) {
    const clash = BOOKINGS.find(
      (b) =>
        !b.status &&
        b.courtKey === block.courtKey &&
        b.dayOffset === block.dayOffset &&
        b.startHour >= block.startHour &&
        b.startHour < block.endHour,
    );
    if (clash)
      throw new Error(`Seed booking at ${clash.courtKey} ${clash.startHour}:00 is inside a block`);
  }
}

// Children first: Postgres refuses to delete a row that others still reference (onDelete: Restrict).
async function wipeDatabase(tx: Prisma.TransactionClient): Promise<void> {
  await tx.review.deleteMany();
  await tx.payment.deleteMany();
  await tx.booking.deleteMany();
  await tx.block.deleteMany();
  await tx.pricingRule.deleteMany();
  await tx.operatingHours.deleteMany();
  await tx.court.deleteMany();
  await tx.venue.deleteMany();
  await tx.refreshToken.deleteMany();
  await tx.user.deleteMany();
}

// ─── Main ────────────────────────────────────────────────────────────────────

/**
 * The seed deletes every row. On your own machine that's the point; anywhere else (the live demo
 * on Neon) it must be asked for explicitly, so a wrong DATABASE_URL in a shell can't wipe it.
 */
function assertAllowedToWipe(): void {
  const host = new URL(env.DATABASE_URL).hostname;
  if (LOCAL_DB_HOSTS.has(host) || process.env.SEED_CONFIRM === RESET_CONFIRMATION) return;
  throw new Error(
    `Refusing to wipe the database on "${host}". To reset a hosted demo database on purpose, ` +
      `run \`npm run db:seed:demo\` (it sets SEED_CONFIRM=${RESET_CONFIRMATION}).`,
  );
}

async function main(): Promise<void> {
  assertAllowedToWipe();
  assertNoOverlaps();

  // Hashing is slow on purpose (that's what makes it brute-force resistant): do it once, outside the transaction.
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, BCRYPT_ROUNDS);
  const adminPasswordHash =
    ADMIN_PASSWORD === DEMO_PASSWORD
      ? passwordHash
      : await bcrypt.hash(ADMIN_PASSWORD, BCRYPT_ROUNDS);
  const now = new Date();
  const today = getKathmanduDate(now);

  const counts = await prisma.$transaction(
    async (tx) => {
      await wipeDatabase(tx);

      // Users
      await tx.user.create({
        data: {
          name: 'KhelSlot Admin',
          email: 'admin@example.com',
          phone: '9841000000',
          passwordHash: adminPasswordHash,
          role: Role.ADMIN,
        },
      });
      const ownerIds = new Map<string, string>();
      for (const owner of OWNERS) {
        const { id } = await tx.user.create({
          data: {
            name: owner.name,
            email: owner.email,
            phone: owner.phone,
            passwordHash,
            role: Role.OWNER,
          },
        });
        ownerIds.set(owner.key, id);
      }
      const playerIds: string[] = [];
      for (const player of PLAYERS) {
        const { id } = await tx.user.create({
          data: { ...player, passwordHash, role: Role.PLAYER },
        });
        playerIds.push(id);
      }

      // Venues → courts → opening hours + pricing (nested create: Prisma fills in the foreign keys)
      const courtsByKey = new Map<string, { id: string; venueId: string; venue: VenueSeed }>();
      for (const venue of VENUES) {
        const created = await tx.venue.create({
          data: {
            ownerId: ownerIds.get(venue.ownerKey)!, // `!`: every ownerKey is typed to exist in OWNERS
            name: venue.name,
            slug: venue.slug,
            description: venue.description,
            area: venue.area,
            city: venue.city,
            address: venue.address,
            lat: venue.lat,
            lng: venue.lng,
            phone: venue.phone,
            amenities: venue.amenities,
            // Served by the frontend (Vercel in production, Vite locally), so they need no
            // Cloudinary account. The venues service accepts this folder as a photo source.
            images: venue.photos.map((file) => `${env.FRONTEND_URL}/demo-venues/${file}`),
            status: venue.status,
            rejectionReason: venue.rejectionReason ?? null,
          },
        });
        for (const court of venue.courts) {
          const createdCourt = await tx.court.create({
            data: {
              venueId: created.id,
              name: court.name,
              type: court.type,
              surface: court.surface,
              operatingHours: {
                create: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
                  dayOfWeek,
                  openMinute: OPEN_MINUTE,
                  closeMinute: CLOSE_MINUTE,
                })),
              },
              // Three rules covering the whole day: normal, peak, normal. dayOfWeek null = every day.
              pricingRules: {
                create: [
                  {
                    startMinute: OPEN_MINUTE,
                    endMinute: PEAK_START_MINUTE,
                    pricePaisa: toPaisa(venue.normalPriceRupees),
                  },
                  {
                    startMinute: PEAK_START_MINUTE,
                    endMinute: PEAK_END_MINUTE,
                    pricePaisa: toPaisa(venue.peakPriceRupees),
                  },
                  {
                    startMinute: PEAK_END_MINUTE,
                    endMinute: CLOSE_MINUTE,
                    pricePaisa: toPaisa(venue.normalPriceRupees),
                  },
                ],
              },
            },
          });
          courtsByKey.set(court.key, { id: createdCourt.id, venueId: created.id, venue });
        }
      }

      const getCourt = (key: string) => {
        const court = courtsByKey.get(key);
        if (!court) throw new Error(`Unknown court key "${key}" in seed data`);
        return court;
      };

      // Blocks
      for (const block of BLOCKS) {
        const date = addDays(today, block.dayOffset);
        await tx.block.create({
          data: {
            courtId: getCourt(block.courtKey).id,
            startsAt: kathmanduDateTimeToUtc(date, block.startHour * 60),
            endsAt: kathmanduDateTimeToUtc(date, block.endHour * 60),
            reason: block.reason,
          },
        });
      }

      // Bookings (+ a payment for every paid online booking)
      const reviewable: { bookingId: string; venueId: string; userId: string }[] = [];
      let paymentNumber = 0;
      for (const seed of BOOKINGS) {
        const court = getCourt(seed.courtKey);
        const startMinute = seed.startHour * 60;
        const date = addDays(today, seed.dayOffset);
        const startsAt = kathmanduDateTimeToUtc(date, startMinute);
        const endsAt = addMinutes(startsAt, SLOT_MINUTES);
        const pricePaisa = priceForSlot(court.venue, startMinute);
        const status =
          seed.status ?? (endsAt <= now ? BookingStatus.COMPLETED : BookingStatus.CONFIRMED);
        const isWalkIn = seed.walkIn !== undefined;
        const userId = seed.player === undefined ? null : playerIds[seed.player]!;

        // Pretend online bookings were made 2 days ahead (but never in the future).
        const createdAt = new Date(
          Math.min(addMinutes(startsAt, -2 * 24 * 60).getTime(), addMinutes(now, -60).getTime()),
        );

        const booking = await tx.booking.create({
          data: {
            courtId: court.id,
            userId,
            startsAt,
            endsAt,
            pricePaisa,
            status,
            source: isWalkIn ? BookingSource.WALK_IN : BookingSource.ONLINE,
            // Walk-ins are entered by the owner and confirmed at once: no hold.
            holdExpiresAt: isWalkIn ? null : addMinutes(createdAt, HOLD_DURATION_MINUTES),
            customerName: seed.walkIn?.name ?? null,
            customerPhone: seed.walkIn?.phone ?? null,
            createdAt,
          },
        });

        // Walk-ins pay cash at the venue; cancelled/expired seed bookings were never paid, unless
        // marked with `refund`. An online no-show paid in advance (and keeps the payment).
        const isPaidOnline =
          !isWalkIn &&
          (status === BookingStatus.CONFIRMED ||
            status === BookingStatus.COMPLETED ||
            status === BookingStatus.NO_SHOW ||
            seed.refund !== undefined);
        if (isPaidOnline) {
          paymentNumber += 1;
          await tx.payment.create({
            data: {
              bookingId: booking.id,
              pidx: `seed-pidx-${String(paymentNumber).padStart(3, '0')}`, // fake Khalti id
              amountPaisa: pricePaisa,
              status: seed.refund ?? PaymentStatus.COMPLETED,
              refundedAt: seed.refund === PaymentStatus.REFUNDED ? addMinutes(now, -24 * 60) : null,
              createdAt: addMinutes(createdAt, 3),
            },
          });
        }

        if (status === BookingStatus.COMPLETED && userId) {
          reviewable.push({ bookingId: booking.id, venueId: court.venueId, userId });
        }
      }

      // Reviews: only on completed online bookings (the rule in modules/reviews/review-eligibility.ts)
      for (const [index, review] of REVIEWS.entries()) {
        const target = reviewable[index];
        if (!target) break;
        await tx.review.create({
          data: {
            ...target,
            ...review,
            ownerRepliedAt: review.ownerReply ? addMinutes(now, -60) : null,
          },
        });
      }

      return {
        users: await tx.user.count(),
        venues: await tx.venue.count(),
        courts: await tx.court.count(),
        bookings: await tx.booking.count(),
        payments: await tx.payment.count(),
        blocks: await tx.block.count(),
        reviews: await tx.review.count(),
      };
    },
    // ~400 sequential inserts: about 2 s locally, but over a minute from a CI runner far from the
    // hosted database (each insert is one network round trip). The default 5 s is far too tight.
    { timeout: 180_000 },
  );

  console.log(`Seeded (today in Kathmandu: ${today}):`, counts);
  console.log(`Demo accounts use the password "${DEMO_PASSWORD}".`);
  if (ADMIN_PASSWORD !== DEMO_PASSWORD) console.log('The admin uses SEED_ADMIN_PASSWORD instead.');
}

try {
  await main();
} catch (error) {
  console.error('Seed failed:', error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
