import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';

import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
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

// Only our frontend may read API responses from a browser. `credentials: true` lets the browser
// send and receive the refresh-token cookie on cross-origin requests (5173 → 4000).
app.use(cors({ origin: env.FRONTEND_URL, credentials: true }));
app.use(express.json());
app.use(cookieParser());

app.use('/api/health', healthRouter);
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
