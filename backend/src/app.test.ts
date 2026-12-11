import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { app } from './app.js';
import { errorHandler } from './middleware/error-handler.js';
import { requestLogger } from './middleware/request-logger.js';

describe('app-wide middleware', () => {
  it('sends security headers and hides the framework', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['strict-transport-security']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('gives every response a request id', async () => {
    const first = await request(app).get('/api/health');
    const second = await request(app).get('/api/health');
    expect(first.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(second.headers['x-request-id']).not.toBe(first.headers['x-request-id']);
  });

  it('keeps a safe request id from a proxy, and replaces an unsafe one', async () => {
    const kept = await request(app).get('/api/health').set('X-Request-Id', 'render-abc-123');
    expect(kept.headers['x-request-id']).toBe('render-abc-123');

    const replaced = await request(app)
      .get('/api/health')
      .set('X-Request-Id', 'x'.repeat(65) + ' "injected": true');
    expect(replaced.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('lets only the frontend origin read responses from a browser', async () => {
    const allowed = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');

    const other = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(other.headers['access-control-allow-origin']).not.toBe('https://evil.example');
  });

  it('refuses a body over 100 kB before parsing it', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ email: 'a@b.com', password: 'x'.repeat(110_000) }));
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});

describe('errorHandler', () => {
  it('hides an unexpected error behind a generic 500, with the request id to report', async () => {
    const testApp = express();
    testApp.use(requestLogger);
    testApp.get('/boom', () => {
      throw new Error('database password is hunter2');
    });
    testApp.use(errorHandler);

    const res = await request(testApp).get('/boom');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' },
    });
    expect(res.headers['x-request-id']).toBeDefined();
  });
});
