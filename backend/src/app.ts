import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';

import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { apiRateLimit } from './middleware/rate-limit.js';
import { requestLogger } from './middleware/request-logger.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { blocksRouter, courtBlocksRouter } from './modules/blocks/blocks.routes.js';
import {
  bookingsRouter,
  courtWalkInsRouter,
  myBookingsRouter,
} from './modules/bookings/bookings.routes.js';
import { venueCalendarRouter } from './modules/calendar/calendar.routes.js';
import { courtsRouter, venueCourtsRouter } from './modules/courts/courts.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { paymentsRouter } from './modules/payments/payments.routes.js';
import {
  myVenueReviewsRouter,
  reviewsRouter,
  venueReviewsRouter,
} from './modules/reviews/reviews.routes.js';
import { courtSlotsRouter } from './modules/slots/slots.routes.js';
import { venueStatsRouter } from './modules/stats/stats.routes.js';
import { uploadsRouter } from './modules/uploads/uploads.routes.js';
import { myVenuesRouter, venuesRouter } from './modules/venues/venues.routes.js';

// Builds the app without starting it, so tests (Supertest) can import `app` directly.
export const app = express();

// Behind proxies, the TCP peer is the proxy, not the visitor. With N trusted hops, `req.ip` is the
// address the N-th proxy from us saw, read from X-Forwarded-For (env.ts explains the value).
app.set('trust proxy', env.TRUST_PROXY_HOPS);

// First, so even a request that fails in a later middleware gets an id and a log line.
app.use(requestLogger);
// Security headers on every response. For a JSON API the important ones are
// X-Content-Type-Options: nosniff (a browser never runs our JSON as a script),
// Strict-Transport-Security (HTTPS only, once deployed), and dropping X-Powered-By (no free hint
// that we run Express). Its Content-Security-Policy matters for the HTML the frontend host serves.
app.use(helmet());
// Only our frontend may read API responses from a browser. `credentials: true` lets the browser
// send and receive the refresh-token cookie on cross-origin requests (5173 → 4000).
app.use(cors({ origin: env.FRONTEND_URL, credentials: true }));
// An explicit body size cap (the default, spelled out): bigger bodies get 413 before parsing.
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

app.use('/api/health', healthRouter);
// After health (hosts poll it constantly), before every other route.
app.use('/api', apiRateLimit);
app.use('/api/auth', authRouter);
app.use('/api/venues/:venueId/courts', venueCourtsRouter);
app.use('/api/venues/:slug/reviews', venueReviewsRouter);
app.use('/api/venues', venuesRouter);
app.use('/api/courts', courtsRouter);
app.use('/api/courts', courtSlotsRouter);
app.use('/api/courts/:courtId/walk-ins', courtWalkInsRouter);
app.use('/api/courts/:courtId/blocks', courtBlocksRouter);
app.use('/api/blocks', blocksRouter);
app.use('/api/me/venues/:venueId/calendar', venueCalendarRouter);
app.use('/api/me/venues/:venueId/stats', venueStatsRouter);
app.use('/api/me/venues/:venueId/reviews', myVenueReviewsRouter);
app.use('/api/me/venues', myVenuesRouter);
app.use('/api/bookings', bookingsRouter);
app.use('/api/me/bookings', myBookingsRouter);
app.use('/api/payments', paymentsRouter);
app.use('/api/reviews', reviewsRouter);
app.use('/api/uploads', uploadsRouter);
app.use('/api/admin', adminRouter);

// Order matters: these two run only if no router above handled the request (or one threw).
app.use(notFoundHandler);
app.use(errorHandler);
