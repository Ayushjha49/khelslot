import express from 'express';
import request, { type Response } from 'supertest';
import { describe, expect, it } from 'vitest';

import { app } from '../../app.js';
import { errorHandler } from '../../middleware/error-handler.js';
import { requireAuth } from '../../middleware/require-auth.js';
import { requireRole } from '../../middleware/require-role.js';

const PASSWORD = 'correct-horse-42';

function registerBody(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Test Player',
    email: 'player@test.com',
    phone: '9800000000',
    password: PASSWORD,
    ...overrides,
  };
}

async function registerUser(overrides: Record<string, unknown> = {}) {
  return request(app).post('/api/auth/register').send(registerBody(overrides));
}

/** "refreshToken=abc123" from the Set-Cookie header, ready to send back in a Cookie header. */
function getRefreshCookie(res: Response): string {
  const setCookie = res.headers['set-cookie'] as unknown as string[] | undefined;
  const cookie = setCookie?.find((value) => value.startsWith('refreshToken='));
  if (!cookie) throw new Error('No refreshToken cookie in response');
  return cookie.split(';')[0]!;
}

describe('POST /api/auth/register', () => {
  it('creates a user, returns an access token and sets an httpOnly refresh cookie', async () => {
    const res = await registerUser({ email: '  Player@Test.COM ' });

    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({ email: 'player@test.com', role: 'PLAYER' });
    expect(res.body.data.user).not.toHaveProperty('passwordHash');
    expect(res.body.data.accessToken).toEqual(expect.any(String));

    const setCookie = String(res.headers['set-cookie']);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('Path=/api/auth');
  });

  it('rejects a duplicate email with 409', async () => {
    await registerUser();
    const res = await registerUser({ email: 'PLAYER@test.com' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('does not allow signing up as ADMIN', async () => {
    const res = await registerUser({ role: 'ADMIN' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('POST /api/auth/login', () => {
  it('logs in with the right password', async () => {
    await registerUser();
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'player@test.com', password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toEqual(expect.any(String));
    expect(getRefreshCookie(res)).toMatch(/^refreshToken=.+/);
  });

  it('rejects a wrong password with 401', async () => {
    await registerUser();
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'player@test.com', password: 'wrong-password' });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('gives an unknown email the exact same answer as a wrong password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@test.com', password: PASSWORD });

    expect(res.status).toBe(401);
    expect(res.body.error).toEqual({
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid email or password',
    });
  });
});

describe('GET /api/auth/me', () => {
  it('returns 401 without a token', async () => {
    const res = await request(app).get('/api/auth/me');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns the current user with a valid token', async () => {
    const { body } = await registerUser();
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${body.data.accessToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe('player@test.com');
  });
});

describe('POST /api/auth/refresh', () => {
  it('rotates the refresh token: the new one works, the old one is dead', async () => {
    const oldCookie = getRefreshCookie(await registerUser());

    const first = await request(app).post('/api/auth/refresh').set('Cookie', oldCookie);
    expect(first.status).toBe(200);
    expect(first.body.data.accessToken).toEqual(expect.any(String));
    const newCookie = getRefreshCookie(first);
    expect(newCookie).not.toBe(oldCookie);

    const second = await request(app).post('/api/auth/refresh').set('Cookie', newCookie);
    expect(second.status).toBe(200);
  });

  it('detects reuse of an old token and revokes every session of that user', async () => {
    const oldCookie = getRefreshCookie(await registerUser());
    const newCookie = getRefreshCookie(
      await request(app).post('/api/auth/refresh').set('Cookie', oldCookie),
    );

    // An attacker replays the stolen, already-used token...
    const replay = await request(app).post('/api/auth/refresh').set('Cookie', oldCookie);
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('REFRESH_TOKEN_REUSED');

    // ...so the legitimate (newest) token was revoked too.
    const afterReuse = await request(app).post('/api/auth/refresh').set('Cookie', newCookie);
    expect(afterReuse.status).toBe(401);
  });

  it('returns 401 without a cookie', async () => {
    const res = await request(app).post('/api/auth/refresh');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/auth/logout', () => {
  it('revokes the refresh token, so it can no longer be used', async () => {
    const cookie = getRefreshCookie(await registerUser());

    const logout = await request(app).post('/api/auth/logout').set('Cookie', cookie);
    expect(logout.status).toBe(200);

    const refresh = await request(app).post('/api/auth/refresh').set('Cookie', cookie);
    expect(refresh.status).toBe(401);
  });
});

describe('requireRole', () => {
  // Real owner endpoints arrive with venue management; until then, a tiny app guarded the same way.
  const guardedApp = express();
  guardedApp.get('/owner-only', requireAuth, requireRole('OWNER'), (_req, res) => {
    res.json({ success: true, data: null });
  });
  guardedApp.use(errorHandler);

  it('returns 401 without a token', async () => {
    const res = await request(guardedApp).get('/owner-only');
    expect(res.status).toBe(401);
  });

  it('returns 403 for a player', async () => {
    const { body } = await registerUser({ role: 'PLAYER' });
    const res = await request(guardedApp)
      .get('/owner-only')
      .set('Authorization', `Bearer ${body.data.accessToken}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('lets an owner through', async () => {
    const { body } = await registerUser({ role: 'OWNER', email: 'owner@test.com' });
    const res = await request(guardedApp)
      .get('/owner-only')
      .set('Authorization', `Bearer ${body.data.accessToken}`);

    expect(res.status).toBe(200);
  });
});
