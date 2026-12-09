import cors from 'cors';
import express from 'express';

import { env } from './config/env.js';
import { healthRouter } from './modules/health/health.routes.js';

// Builds the app without starting it, so tests (Supertest) can import `app` directly.
export const app = express();

// Only our frontend may read API responses from a browser. `credentials: true` is needed
// from Stage 2 on, when the refresh token travels in an httpOnly cookie.
app.use(cors({ origin: env.FRONTEND_URL, credentials: true }));
app.use(express.json());

app.use('/api/health', healthRouter);
