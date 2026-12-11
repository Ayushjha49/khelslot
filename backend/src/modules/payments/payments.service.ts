import { randomUUID } from 'node:crypto';

import { env } from '../../config/env.js';
import { BookingStatus, PaymentStatus, type Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import {
  initiateKhaltiPayment,
  isKhaltiConfigured,
  KhaltiError,
  lookupKhaltiPayment,
} from '../../lib/khalti.js';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';
import { isExclusionConstraintError } from '../../lib/prisma-errors.js';
import { emitSlotUpdated, emitVenueBookingEvent } from '../../lib/socket.js';
import { formatMinuteOfDay, getKathmanduDate, getKathmanduMinuteOfDay } from '../../lib/time.js';
import { canTransition, getEffectiveStatus } from '../bookings/booking-status.js';
import {
  bookingInclude,
  getOwnedBookingOrThrow,
  toBookingView,
  toVenueBookingEvent,
} from '../bookings/bookings.service.js';
import { fireAndForget, notifyBookingConfirmed } from '../notifications/notifications.service.js';
import { interpretKhaltiStatus } from './khalti-status.js';

/**
 * Khalti payments, server side. The flow (docs.khalti.com, Web Checkout):
 *
 *   1. initiate: we ask Khalti for a payment link for the booking's price → redirect the player.
 *   2. The player pays (or cancels) on Khalti's page; Khalti redirects them to our return_url
 *      (/payment/callback) with ?pidx=…&status=…&amount=… in the URL.
 *   3. verify: the frontend sends us ONLY the pidx. We ask Khalti's lookup API what really
 *      happened. The redirect's query string is typed by whoever holds the browser, so its
 *      `status=Completed` proves nothing; Khalti's docs say to use lookup for the final answer.
 */

const NO_OVERLAP_CONSTRAINT = 'bookings_no_overlap';

/** Reuse an open payment link only if it still has this long to live. */
const LINK_REUSE_MARGIN_MS = 60_000;

function assertKhaltiConfigured(): void {
  if (!isKhaltiConfigured()) {
    throw new AppError(
      503,
      'Online payment is not set up on this server',
      'PAYMENTS_NOT_CONFIGURED',
    );
  }
}

function providerError(error: KhaltiError): AppError {
  // Full details for us (Khalti's body may explain a refusal), a calm message for the player.
  logger.error({ err: error, responseBody: error.responseBody }, 'khalti request failed');
  return new AppError(
    502,
    'Khalti could not be reached or refused the request. Please try again.',
    'PAYMENT_PROVIDER_ERROR',
  );
}

/** "Kalanki Futsal · Court A · 2026-12-14 18:00", shown to the player on Khalti's page. */
function describeBooking(booking: Awaited<ReturnType<typeof getOwnedBookingOrThrow>>): string {
  const date = getKathmanduDate(booking.startsAt);
  const time = formatMinuteOfDay(getKathmanduMinuteOfDay(booking.startsAt));
  return `${booking.court.venue.name} · ${booking.court.name} · ${date} ${time}`;
}

/**
 * Starts paying for one of the player's holds. The amount is the booking's stored price (set by
 * the server when the hold was made), never a number from the request.
 *
 * Clicking "Pay" twice reuses the link from the first click while it's still valid, so a player
 * doesn't end up with two payment pages for one booking. (Two clicks in the same instant can still
 * create two links; if both get paid, verify confirms one and flags the other REFUND_REQUIRED.
 * Locking the booking across Khalti's HTTP call would hold a DB transaction open on a network
 * call, which is worse.)
 */
export async function startKhaltiPayment(userId: string, bookingId: string, now = new Date()) {
  assertKhaltiConfigured();
  const booking = await getOwnedBookingOrThrow(bookingId, userId);

  const status = getEffectiveStatus(booking, now);
  if (status === BookingStatus.CONFIRMED || status === BookingStatus.COMPLETED) {
    throw new AppError(409, 'This booking is already paid', 'ALREADY_PAID');
  }
  if (status !== BookingStatus.PENDING) {
    throw new AppError(
      409,
      `This booking is ${status.toLowerCase()}, so it can't be paid. Pick the slot again.`,
      'BOOKING_NOT_PAYABLE',
    );
  }

  const openPayment = await prisma.payment.findFirst({
    where: {
      bookingId,
      status: PaymentStatus.INITIATED,
      expiresAt: { gt: new Date(now.getTime() + LINK_REUSE_MARGIN_MS) },
      paymentUrl: { not: null },
    },
    orderBy: { createdAt: 'desc' },
  });
  if (openPayment) {
    return {
      pidx: openPayment.pidx,
      paymentUrl: openPayment.paymentUrl!,
      expiresAt: openPayment.expiresAt!,
    };
  }

  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { name: true, email: true, phone: true },
  });
  // Our payment id doubles as Khalti's purchase_order_id: unique per attempt, as Khalti asks, and
  // it lets us find the attempt from Khalti's dashboard.
  const paymentId = randomUUID();

  let khalti;
  try {
    khalti = await initiateKhaltiPayment({
      returnUrl: `${env.FRONTEND_URL}/payment/callback`,
      websiteUrl: env.FRONTEND_URL,
      amountPaisa: booking.pricePaisa,
      purchaseOrderId: paymentId,
      purchaseOrderName: describeBooking(booking),
      customerInfo: user,
    });
  } catch (error) {
    if (error instanceof KhaltiError) throw providerError(error);
    throw error;
  }

  await prisma.payment.create({
    data: {
      id: paymentId,
      bookingId,
      pidx: khalti.pidx,
      amountPaisa: booking.pricePaisa,
      status: PaymentStatus.INITIATED,
      paymentUrl: khalti.paymentUrl,
      expiresAt: khalti.expiresAt,
      rawResponse: khalti.raw as Prisma.InputJsonValue,
    },
  });
  return { pidx: khalti.pidx, paymentUrl: khalti.paymentUrl, expiresAt: khalti.expiresAt };
}

/**
 * Settles a payment with Khalti's own answer. Safe to call any number of times (idempotent):
 *   - a payment that is already settled is returned as it is, without asking Khalti again;
 *   - two verifies at the same moment are serialised by a row lock on the payment, and the second
 *     one sees the first one's result instead of confirming twice.
 */
export async function verifyKhaltiPayment(userId: string, pidx: string, now = new Date()) {
  assertKhaltiConfigured();

  const payment = await prisma.payment.findUnique({
    where: { pidx },
    include: { booking: { select: { userId: true } } },
  });
  if (!payment) {
    throw new AppError(404, 'Payment not found', 'NOT_FOUND');
  }
  if (payment.booking.userId !== userId) {
    throw new AppError(403, 'This is not your payment', 'FORBIDDEN');
  }
  return settleKhaltiPayment(payment, now);
}

/**
 * The part of verify that doesn't care who is asking: ask Khalti, record the answer, confirm the
 * booking if it was paid. Used by the verify endpoint (after its ownership check) and by the
 * re-check job for players who paid but never came back to our callback page.
 */
export async function settleKhaltiPayment(
  payment: {
    id: string;
    pidx: string;
    bookingId: string;
    amountPaisa: number;
    status: PaymentStatus;
  },
  now = new Date(),
) {
  const { pidx } = payment;
  if (payment.status !== PaymentStatus.INITIATED) {
    return getPaymentResult(payment.id, now);
  }

  let lookup;
  try {
    lookup = await lookupKhaltiPayment(pidx);
  } catch (error) {
    if (error instanceof KhaltiError) throw providerError(error);
    throw error;
  }
  const outcome = interpretKhaltiStatus(lookup.status);
  const raw = lookup.raw as Prisma.InputJsonValue;

  // True only when THIS call moved the booking to CONFIRMED: the one moment worth announcing.
  let didConfirm = false;
  try {
    didConfirm = await prisma.$transaction(async (tx) => {
      const [locked] = await tx.$queryRaw<{ status: PaymentStatus }[]>`
        SELECT status FROM payments WHERE id = ${payment.id}::uuid FOR UPDATE`;
      // Another verify settled it while we were asking Khalti: keep its result.
      if (locked?.status !== PaymentStatus.INITIATED) return false;

      if (outcome === 'UNSETTLED') {
        // Pending/Initiated/Refunded…: Khalti says "hold". Record what it said, change nothing.
        await tx.payment.update({ where: { id: payment.id }, data: { rawResponse: raw } });
        return false;
      }
      if (outcome !== 'PAID') {
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: outcome === 'CANCELLED' ? PaymentStatus.CANCELLED : PaymentStatus.FAILED,
            rawResponse: raw,
          },
        });
        return false;
      }

      // Paid. The amount must be exactly what we asked for; anything else is never accepted as
      // payment for the booking (the money is flagged for refund and we look into it).
      const isAmountCorrect = lookup.totalAmountPaisa === payment.amountPaisa;
      if (!isAmountCorrect) {
        logger.error(
          { pidx, expectedPaisa: payment.amountPaisa, receivedPaisa: lookup.totalAmountPaisa },
          'khalti amount mismatch',
        );
      }
      const isConfirmed =
        isAmountCorrect && (await confirmBookingForPayment(tx, payment.bookingId, now));
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: isConfirmed ? PaymentStatus.COMPLETED : PaymentStatus.REFUND_REQUIRED,
          transactionId: lookup.transactionId,
          rawResponse: raw,
        },
      });
      return isConfirmed;
    });
  } catch (error) {
    // Last line of defense: our own check said the slot was free, but the constraint disagreed.
    // The booking stays as it was; the money is flagged for refund.
    if (!isExclusionConstraintError(error, NO_OVERLAP_CONSTRAINT)) throw error;
    await prisma.payment.updateMany({
      where: { id: payment.id, status: PaymentStatus.INITIATED },
      data: {
        status: PaymentStatus.REFUND_REQUIRED,
        transactionId: lookup.transactionId,
        rawResponse: raw,
      },
    });
  }

  const result = await getPaymentResult(payment.id, now);
  // After the commit: the slot goes HELD → BOOKED for viewers (or EXPIRED → BOOKED for a late
  // payment), and the owner hears about a new paid booking.
  if (didConfirm) {
    emitSlotUpdated(result.booking.court.id, result.booking.startsAt);
    emitVenueBookingEvent('booking:confirmed', toVenueBookingEvent(result.booking));
    fireAndForget(
      notifyBookingConfirmed(result.booking.id),
      `confirmation emails for booking ${result.booking.id}`,
    );
  }
  return result;
}

/**
 * Confirms the booking a completed payment belongs to, if that is still possible. Returns false
 * when it isn't (the booking was cancelled, is already paid, or its slot was given to someone
 * else after the hold ran out); the caller then flags the payment for a refund.
 */
async function confirmBookingForPayment(
  tx: Prisma.TransactionClient,
  bookingId: string,
  now: Date,
): Promise<boolean> {
  // Same court lock as createBooking: while we check "is the slot still free", no new hold on this
  // court can be inserted. Lock order is the same everywhere (court before its bookings).
  await tx.$queryRaw`
    SELECT id FROM courts
     WHERE id = (SELECT court_id FROM bookings WHERE id = ${bookingId}::uuid)
       FOR UPDATE`;
  const booking = await tx.booking.findUniqueOrThrow({ where: { id: bookingId } });

  // Still PENDING (even if the hold ran out a moment ago): the row has kept the slot all along,
  // because createBooking expires a lapsed hold before taking its slot.
  // EXPIRED: the policy for late payments: confirm if nobody has taken the slot since.
  if (!canTransition(booking.status, BookingStatus.CONFIRMED)) return false;

  if (booking.status === BookingStatus.EXPIRED) {
    const overlap = { startsAt: { lt: booking.endsAt }, endsAt: { gt: booking.startsAt } };
    // Lapsed holds in the way don't count (same rule as createBooking).
    await tx.booking.updateMany({
      where: {
        courtId: booking.courtId,
        status: BookingStatus.PENDING,
        holdExpiresAt: { lte: now },
        ...overlap,
      },
      data: { status: BookingStatus.EXPIRED },
    });
    const taken = await tx.booking.count({
      where: {
        courtId: booking.courtId,
        id: { not: booking.id },
        status: { in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] },
        ...overlap,
      },
    });
    if (taken > 0) return false;
  }

  // Conditional update: only from the status we just checked (the cron job may run meanwhile).
  const { count } = await tx.booking.updateMany({
    where: { id: booking.id, status: booking.status },
    data: { status: BookingStatus.CONFIRMED },
  });
  return count === 1;
}

/** What verify answers: the payment attempt and the booking as they are now. */
async function getPaymentResult(paymentId: string, now: Date) {
  const payment = await prisma.payment.findUniqueOrThrow({
    where: { id: paymentId },
    include: { booking: { include: bookingInclude } },
  });
  return {
    payment: {
      pidx: payment.pidx,
      status: payment.status,
      amountPaisa: payment.amountPaisa,
      transactionId: payment.transactionId,
    },
    booking: toBookingView(payment.booking, now),
  };
}
