import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import type { AuthUser } from '../modules/auth/auth.tokens.js';
import { errorHandler } from './error-handler.js';
import { createRateLimit } from './rate-limit.js';

// The app's limiters are switched off in tests (they fire many requests from one IP), so these
// tests build their own, switched on, in a tiny app around a route that always answers 200.
function appWithLimit(keyBy: 'ip' | 'user', limit = 2) {
  const testApp = express();
  // Stands in for requireAuth: the test picks who is "logged in" through a header.
  testApp.use((req, _res, next) => {
    const userId = req.headers['x-test-user'];
    if (typeof userId === 'string') req.user = { id: userId, role: 'PLAYER' } as AuthUser;
    next();
  });
  testApp.post(
    '/',
    createRateLimit({ windowMs: 60_000, limit, keyBy, isEnabled: true }),
    (_req, res) => {
      res.json({ success: true, data: null });
    },
  );
  testApp.use(errorHandler);
  return testApp;
}

describe('createRateLimit', () => {
  it('answers 429 in the usual error shape once the limit is used up, and says so in headers', async () => {
    const testApp = appWithLimit('ip');
    const first = await request(testApp).post('/');
    expect(first.status).toBe(200);
    expect(first.headers.ratelimit).toBeDefined();
    await request(testApp).post('/');

    const third = await request(testApp).post('/');
    expect(third.status).toBe(429);
    expect(third.body).toEqual({
      success: false,
      error: { code: 'TOO_MANY_REQUESTS', message: 'Too many requests, please try again later' },
    });
  });

  it('counts each logged-in user separately, even behind one shared IP', async () => {
    const testApp = appWithLimit('user', 1);
    expect((await request(testApp).post('/').set('x-test-user', 'sita')).status).toBe(200);
    expect((await request(testApp).post('/').set('x-test-user', 'sita')).status).toBe(429);
    // Same IP (all Supertest requests come from 127.0.0.1), different player: not blocked.
    expect((await request(testApp).post('/').set('x-test-user', 'ram')).status).toBe(200);
  });

  it('falls back to the IP when nobody is logged in', async () => {
    const testApp = appWithLimit('user', 1);
    expect((await request(testApp).post('/')).status).toBe(200);
    expect((await request(testApp).post('/')).status).toBe(429);
  });

  it('limits failed logins per account, whatever the IP, and never counts a correct password', async () => {
    const testApp = express();
    testApp.use(express.json());
    testApp.post(
      '/login',
      createRateLimit({
        windowMs: 60_000,
        limit: 2,
        keyBy: 'email',
        shouldCountOnlyFailures: true,
        isEnabled: true,
      }),
      (req, res) => {
        const isCorrect = (req.body as { password?: string }).password === 'right';
        res.status(isCorrect ? 200 : 401).json({ success: isCorrect, data: null });
      },
    );
    testApp.use(errorHandler);
    const login = (email: string, password: string) =>
      request(testApp).post('/login').send({ email, password });

    // Correct logins don't use up the allowance.
    for (let i = 0; i < 3; i++) expect((await login('sita@example.com', 'right')).status).toBe(200);
    expect((await login('sita@example.com', 'wrong')).status).toBe(401);
    expect((await login('sita@example.com', 'wrong')).status).toBe(401);
    // Two failures used up sita's allowance: even the right password waits now.
    expect((await login('sita@example.com', 'right')).status).toBe(429);
    // Same IP, another account: not blocked.
    expect((await login('ram@example.com', 'right')).status).toBe(200);
  });

  it('lets listed accounts skip the per-account limit, so nobody can lock a public demo login', async () => {
    const demoEmails = new Set(['sita@example.com']);
    const testApp = express();
    testApp.use(express.json());
    testApp.post(
      '/login',
      createRateLimit({
        windowMs: 60_000,
        limit: 1,
        keyBy: 'email',
        shouldCountOnlyFailures: true,
        shouldSkip: (req) => demoEmails.has((req.body as { email: string }).email),
        isEnabled: true,
      }),
      (_req, res) => {
        res.status(401).json({ success: false, data: null });
      },
    );
    testApp.use(errorHandler);
    const failLogin = (email: string) =>
      request(testApp).post('/login').send({ email, password: 'wrong' });

    for (let i = 0; i < 3; i++) expect((await failLogin('sita@example.com')).status).toBe(401);
    expect((await failLogin('admin@example.com')).status).toBe(401);
    expect((await failLogin('admin@example.com')).status).toBe(429);
  });
});
