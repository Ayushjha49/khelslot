import { describe, expect, it } from 'vitest';

import { signUploadParams } from './cloudinary.js';

describe('signUploadParams', () => {
  it("matches the worked example in Cloudinary's docs", () => {
    // From https://cloudinary.com/documentation/authentication_signatures:
    // "timestamp=1315060510" + secret "abcd" → SHA-1 below.
    expect(signUploadParams({ timestamp: 1315060510 }, 'abcd')).toBe(
      'a21ad0f63beb4de2e5575204b79ab90bffb02c10',
    );
  });
});
