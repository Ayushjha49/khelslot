import { PaymentStatus, Prisma, Role, VenueStatus } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import { prisma } from '../../lib/prisma.js';
import { toPagination } from '../../lib/query-schemas.js';
import { getKathmanduDate, getKathmanduDayWindow } from '../../lib/time.js';
import { revokeAllUserTokens } from '../auth/auth.service.js';
import { fireAndForget, notifyVenueDecision } from '../notifications/notifications.service.js';
import { getTrailingDates } from '../stats/stats-calculation.js';
import { COUNTED_SQL, EARNS_REVENUE_SQL, STATS_WINDOW_DAYS } from '../stats/stats.service.js';
import type {
  AdminPaymentsQuery,
  AdminReviewsQuery,
  AdminUsersQuery,
  AdminVenuesQuery,
  RejectVenueInput,
  RemoveReviewInput,
} from './admin.schema.js';

/**
 * Platform moderation. No ownership checks here: the routes are ADMIN-only (requireRole), and an
 * admin may act on any venue, user, review or payment. Every decision is a conditional update
 * ("only if it is still in the state I saw"), so two admins clicking at the same moment can't
 * both win: the second one changes nothing and sends no second email.
 */

const contains = (text: string) => ({ contains: text, mode: Prisma.QueryMode.insensitive });

// ─── Venues ──────────────────────────────────────────────────────────────────

const adminVenueInclude = {
  owner: { select: { id: true, name: true, email: true, phone: true, deactivatedAt: true } },
  _count: { select: { courts: true } },
} satisfies Prisma.VenueInclude;

/**
 * Venues in any status. The approval queue (PENDING_APPROVAL) is oldest first, first come first
 * served; every other view is newest first.
 */
export async function listAdminVenues(query: AdminVenuesQuery) {
  const where: Prisma.VenueWhereInput = {
    status: query.status,
    ...(query.search && {
      OR: [
        { name: contains(query.search) },
        { area: contains(query.search) },
        { owner: { name: contains(query.search) } },
        { owner: { email: contains(query.search) } },
      ],
    }),
  };
  const direction = query.status === VenueStatus.PENDING_APPROVAL ? 'asc' : 'desc';
  const [venues, total] = await Promise.all([
    prisma.venue.findMany({
      where,
      include: adminVenueInclude,
      orderBy: [{ createdAt: direction }, { id: 'asc' }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    prisma.venue.count({ where }),
  ]);
  return { venues, pagination: toPagination(query.page, query.limit, total) };
}

async function getAdminVenueOrThrow(venueId: string) {
  const venue = await prisma.venue.findUnique({
    where: { id: venueId },
    include: adminVenueInclude,
  });
  if (!venue) {
    throw new AppError(404, 'Venue not found', 'NOT_FOUND');
  }
  return venue;
}

/**
 * Approve: the venue is public from this moment (the public queries read `status` on every
 * request; nothing is cached). Works from PENDING_APPROVAL and from REJECTED (the admin changed
 * their mind). Approving an approved venue changes nothing and sends no email.
 */
export async function approveVenue(venueId: string) {
  await getAdminVenueOrThrow(venueId);
  const { count } = await prisma.venue.updateMany({
    where: { id: venueId, status: { not: VenueStatus.APPROVED } },
    data: { status: VenueStatus.APPROVED, rejectionReason: null },
  });
  if (count === 1) fireAndForget(notifyVenueDecision(venueId), `venue approved email ${venueId}`);
  return getAdminVenueOrThrow(venueId);
}

/**
 * Reject, with a reason the owner sees. From PENDING_APPROVAL (not good enough yet) or from
 * APPROVED (a takedown: the venue disappears publicly at once). Existing bookings are not touched,
 * the same rule as the owner's own on/off switch: players who booked keep their bookings, only
 * new ones become impossible. Rejecting a rejected venue changes nothing.
 */
export async function rejectVenue(venueId: string, input: RejectVenueInput) {
  await getAdminVenueOrThrow(venueId);
  const { count } = await prisma.venue.updateMany({
    where: { id: venueId, status: { not: VenueStatus.REJECTED } },
    data: { status: VenueStatus.REJECTED, rejectionReason: input.reason },
  });
  if (count === 1) fireAndForget(notifyVenueDecision(venueId), `venue rejected email ${venueId}`);
  return getAdminVenueOrThrow(venueId);
}

// ─── Users ───────────────────────────────────────────────────────────────────

// Everything but the password hash.
const adminUserSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  deactivatedAt: true,
  createdAt: true,
  _count: { select: { venues: true, bookings: true } },
} satisfies Prisma.UserSelect;

export async function listAdminUsers(query: AdminUsersQuery) {
  const where: Prisma.UserWhereInput = {
    role: query.role,
    ...(query.state === 'active' && { deactivatedAt: null }),
    ...(query.state === 'deactivated' && { deactivatedAt: { not: null } }),
    ...(query.search && {
      OR: [
        { name: contains(query.search) },
        { email: contains(query.search) },
        { phone: { contains: query.search } },
      ],
    }),
  };
  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: adminUserSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    prisma.user.count({ where }),
  ]);
  return { users, pagination: toPagination(query.page, query.limit, total) };
}

async function getUserForAdminOrThrow(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: adminUserSelect });
  if (!user) {
    throw new AppError(404, 'User not found', 'NOT_FOUND');
  }
  // Admins can't lock each other (or themselves) out from the UI: with one admin account, one
  // misclick would leave nobody able to undo it. Admin accounts are managed in the database.
  if (user.role === Role.ADMIN) {
    throw new AppError(403, 'Admin accounts cannot be deactivated here', 'CANNOT_CHANGE_ADMIN');
  }
  return user;
}

/**
 * Deactivate: the user can't log in, and every refresh token is revoked, so all their sessions
 * end at the next refresh. What stays: their data and bookings (money history), and their venues
 * (to take a venue down, reject it). An access token already issued keeps working until it expires
 * (ACCESS_TOKEN_TTL_MINUTES, 15 by default): the price of not reading the database on every
 * request. See LEARNING notes for the alternative.
 */
export async function deactivateUser(userId: string, now = new Date()) {
  await getUserForAdminOrThrow(userId);
  // Flag first, then revoke: a refresh racing with this either sees the flag or loses its token
  // to the revoke (rotation is a compare-and-set on revokedAt), never neither.
  await prisma.user.updateMany({
    where: { id: userId, deactivatedAt: null },
    data: { deactivatedAt: now },
  });
  await revokeAllUserTokens(userId);
  return getUserForAdminOrThrow(userId);
}

/** Undo: they can log in again. Revoked sessions stay revoked; they simply log in. */
export async function reactivateUser(userId: string) {
  await getUserForAdminOrThrow(userId);
  await prisma.user.updateMany({
    where: { id: userId, deactivatedAt: { not: null } },
    data: { deactivatedAt: null },
  });
  return getUserForAdminOrThrow(userId);
}

// ─── Reviews ─────────────────────────────────────────────────────────────────

const adminReviewInclude = {
  // The admin sees the full name and email (the public sees "Sita S."): moderation needs to know
  // who wrote it.
  user: { select: { id: true, name: true, email: true } },
  venue: { select: { id: true, name: true, slug: true } },
  booking: { select: { startsAt: true } },
} satisfies Prisma.ReviewInclude;

const REVIEW_STATE_WHERE: Record<AdminReviewsQuery['state'], Prisma.ReviewWhereInput> = {
  visible: { removedAt: null },
  removed: { removedAt: { not: null } },
  all: {},
};

export async function listAdminReviews(query: AdminReviewsQuery) {
  const where = REVIEW_STATE_WHERE[query.state];
  const orderBy: Prisma.ReviewOrderByWithRelationInput[] =
    query.sort === 'lowest'
      ? [{ rating: 'asc' }, { createdAt: 'desc' }, { id: 'asc' }]
      : [{ createdAt: 'desc' }, { id: 'asc' }];
  const [reviews, total] = await Promise.all([
    prisma.review.findMany({
      where,
      include: adminReviewInclude,
      orderBy,
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    prisma.review.count({ where }),
  ]);
  return { reviews, pagination: toPagination(query.page, query.limit, total) };
}

async function getAdminReviewOrThrow(reviewId: string) {
  const review = await prisma.review.findUnique({
    where: { id: reviewId },
    include: adminReviewInclude,
  });
  if (!review) {
    throw new AppError(404, 'Review not found', 'NOT_FOUND');
  }
  return review;
}

/**
 * Hide an abusive review (soft delete). From the next request on it's gone from the venue page,
 * the owner's list and the venue's rating. Removing it again keeps the first reason.
 */
export async function removeReview(reviewId: string, input: RemoveReviewInput, now = new Date()) {
  await getAdminReviewOrThrow(reviewId);
  await prisma.review.updateMany({
    where: { id: reviewId, removedAt: null },
    data: { removedAt: now, removalReason: input.reason },
  });
  return getAdminReviewOrThrow(reviewId);
}

/** Undo a removal (a mistake, or an appeal that succeeded). */
export async function restoreReview(reviewId: string) {
  await getAdminReviewOrThrow(reviewId);
  await prisma.review.updateMany({
    where: { id: reviewId, removedAt: { not: null } },
    data: { removedAt: null, removalReason: null },
  });
  return getAdminReviewOrThrow(reviewId);
}

// ─── Payments (refunds) ──────────────────────────────────────────────────────

const adminPaymentInclude = {
  booking: {
    select: {
      id: true,
      startsAt: true,
      endsAt: true,
      status: true,
      user: { select: { name: true, email: true, phone: true } },
      court: { select: { name: true, venue: { select: { name: true } } } },
    },
  },
} satisfies Prisma.PaymentInclude;

// rawResponse is for debugging in the database, not for the admin screen.
const adminPaymentOmit = { rawResponse: true } satisfies Prisma.PaymentOmit;

/**
 * Payments by status; the default is REFUND_REQUIRED, the refunds still owed. That queue is the
 * oldest first (the player who has waited longest), every other view newest first.
 */
export async function listAdminPayments(query: AdminPaymentsQuery) {
  const where = { status: query.status };
  const direction = query.status === PaymentStatus.REFUND_REQUIRED ? 'asc' : 'desc';
  const [payments, total] = await Promise.all([
    prisma.payment.findMany({
      where,
      include: adminPaymentInclude,
      omit: adminPaymentOmit,
      orderBy: [{ updatedAt: direction }, { id: 'asc' }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    prisma.payment.count({ where }),
  ]);
  return { payments, pagination: toPagination(query.page, query.limit, total) };
}

/**
 * Records that the money went back. The refund itself is done by hand in the Khalti merchant
 * dashboard (Khalti's refund API isn't in their public ePayment docs), so this is bookkeeping:
 * REFUND_REQUIRED → REFUNDED. Marking a refunded payment again changes nothing; any other status
 * was never owed a refund → 409.
 */
export async function markPaymentRefunded(paymentId: string, now = new Date()) {
  const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
  if (!payment) {
    throw new AppError(404, 'Payment not found', 'NOT_FOUND');
  }
  if (payment.status !== PaymentStatus.REFUNDED) {
    const { count } = await prisma.payment.updateMany({
      where: { id: paymentId, status: PaymentStatus.REFUND_REQUIRED },
      data: { status: PaymentStatus.REFUNDED, refundedAt: now },
    });
    if (count === 0) {
      throw new AppError(409, 'This payment is not waiting for a refund', 'PAYMENT_NOT_REFUNDABLE');
    }
  }
  return prisma.payment.findUniqueOrThrow({
    where: { id: paymentId },
    include: adminPaymentInclude,
    omit: adminPaymentOmit,
  });
}

// ─── Platform stats ──────────────────────────────────────────────────────────

type BookingTotalsRow = {
  bookingsAllTime: number;
  bookingsRecent: number;
  onlineRevenueAllTime: bigint;
  walkInRevenueAllTime: bigint;
  onlineRevenueRecent: bigint;
  walkInRevenueRecent: bigint;
};

/**
 * The admin's headline numbers. Bookings and revenue follow the owner dashboard's definitions
 * exactly (COUNTED_SQL / EARNS_REVENUE_SQL, by play date in Kathmandu days), so the platform
 * total is the sum of every venue's own figure. Revenue is split by who handled the money:
 * online = paid through Khalti, walk-in = recorded by owners, paid at the desk.
 */
export async function getPlatformStats(now = new Date()) {
  const today = getKathmanduDate(now);
  const from = getKathmanduDayWindow(getTrailingDates(today, STATS_WINDOW_DAYS)[0]!).startsAt;
  const to = getKathmanduDayWindow(today).endsAt;
  const isRecent = Prisma.sql`b.starts_at >= ${from} AND b.starts_at < ${to}`;
  const online = Prisma.sql`${EARNS_REVENUE_SQL} AND b.source = 'ONLINE'`;
  const walkIn = Prisma.sql`${EARNS_REVENUE_SQL} AND b.source = 'WALK_IN'`;

  // bigint for platform-wide money sums: int (2.1 billion paisa = Rs. 21 million) is enough for
  // one venue's month, not for a growing platform's lifetime.
  const [[totals], usersByRole, deactivatedUsers, venuesByStatus, refundsOwed, reviewsRemoved] =
    await Promise.all([
      prisma.$queryRaw<[BookingTotalsRow]>`
        SELECT
          COUNT(*) FILTER (WHERE ${COUNTED_SQL})::int AS "bookingsAllTime",
          COUNT(*) FILTER (WHERE ${COUNTED_SQL} AND ${isRecent})::int AS "bookingsRecent",
          COALESCE(SUM(b.price_paisa) FILTER (WHERE ${online}), 0)::bigint AS "onlineRevenueAllTime",
          COALESCE(SUM(b.price_paisa) FILTER (WHERE ${walkIn}), 0)::bigint AS "walkInRevenueAllTime",
          COALESCE(SUM(b.price_paisa) FILTER (WHERE ${online} AND ${isRecent}), 0)::bigint
            AS "onlineRevenueRecent",
          COALESCE(SUM(b.price_paisa) FILTER (WHERE ${walkIn} AND ${isRecent}), 0)::bigint
            AS "walkInRevenueRecent"
        FROM bookings b`,
      prisma.user.groupBy({ by: ['role'], _count: { _all: true } }),
      prisma.user.count({ where: { deactivatedAt: { not: null } } }),
      prisma.venue.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.payment.aggregate({
        where: { status: PaymentStatus.REFUND_REQUIRED },
        _count: { _all: true },
        _sum: { amountPaisa: true },
      }),
      prisma.review.count({ where: { removedAt: { not: null } } }),
    ]);

  // groupBy leaves out groups with no rows; `?? 0` fills them in.
  const usersPerRole = new Map(usersByRole.map((group) => [group.role, group._count._all]));
  const venuesPerStatus = new Map(venuesByStatus.map((group) => [group.status, group._count._all]));

  return {
    windowDays: STATS_WINDOW_DAYS,
    users: {
      players: usersPerRole.get(Role.PLAYER) ?? 0,
      owners: usersPerRole.get(Role.OWNER) ?? 0,
      deactivated: deactivatedUsers,
    },
    venues: {
      pendingApproval: venuesPerStatus.get(VenueStatus.PENDING_APPROVAL) ?? 0,
      approved: venuesPerStatus.get(VenueStatus.APPROVED) ?? 0,
      rejected: venuesPerStatus.get(VenueStatus.REJECTED) ?? 0,
    },
    bookings: { recent: totals.bookingsRecent, allTime: totals.bookingsAllTime },
    // Number() is exact up to 2^53 paisa (~Rs. 90 trillion): safe to send as a JSON number.
    revenuePaisa: {
      recent: {
        online: Number(totals.onlineRevenueRecent),
        walkIn: Number(totals.walkInRevenueRecent),
      },
      allTime: {
        online: Number(totals.onlineRevenueAllTime),
        walkIn: Number(totals.walkInRevenueAllTime),
      },
    },
    refundsOwed: {
      count: refundsOwed._count._all,
      amountPaisa: refundsOwed._sum.amountPaisa ?? 0,
    },
    reviewsRemoved,
  };
}
