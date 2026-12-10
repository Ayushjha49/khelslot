import { createHash } from 'node:crypto';

import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { app } from '../../app.js';
import { createTestUser } from '../../test/helpers.js';

// .env.test configures a fake Cloudinary account: cloud "khelslot-test", this secret.
const TEST_API_SECRET = 'test-only-cloudinary-secret';

describe('POST /api/uploads/venue-image-signature', () => {
  it('gives an owner a valid signature for exactly the params they must send', async () => {
    const owner = await createTestUser('OWNER');

    const res = await request(app)
      .post('/api/uploads/venue-image-signature')
      .set('Authorization', owner.authHeader);

    expect(res.status).toBe(200);
    const { uploadUrl, apiKey, timestamp, folder, signature } = res.body.data;
    expect(uploadUrl).toBe('https://api.cloudinary.com/v1_1/khelslot-test/image/upload');
    expect(apiKey).toBe('111111111111111');
    expect(Math.abs(timestamp - Date.now() / 1000)).toBeLessThan(60);

    // Recompute it by hand, the way the Cloudinary docs describe: sorted params, joined with &,
    // secret appended, SHA-1. If this matches, Cloudinary will accept the upload.
    const expected = createHash('sha1')
      .update(`folder=${folder}&timestamp=${timestamp}${TEST_API_SECRET}`)
      .digest('hex');
    expect(signature).toBe(expected);

    // The secret itself must never be in the response.
    expect(JSON.stringify(res.body)).not.toContain(TEST_API_SECRET);
  });

  it('is owner-only: 401 without a token, 403 for a player', async () => {
    const player = await createTestUser('PLAYER');

    const anonymous = await request(app).post('/api/uploads/venue-image-signature');
    const asPlayer = await request(app)
      .post('/api/uploads/venue-image-signature')
      .set('Authorization', player.authHeader);

    expect(anonymous.status).toBe(401);
    expect(asPlayer.status).toBe(403);
  });
});
