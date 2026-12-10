import { describe, expect, it } from 'vitest';

import { interpretKhaltiStatus } from './khalti-status.js';

describe('interpretKhaltiStatus', () => {
  it('treats only Completed as paid', () => {
    expect(interpretKhaltiStatus('Completed')).toBe('PAID');
  });

  it('maps cancel and expiry spellings to failures', () => {
    expect(interpretKhaltiStatus('User canceled')).toBe('CANCELLED');
    expect(interpretKhaltiStatus('Canceled')).toBe('CANCELLED');
    expect(interpretKhaltiStatus('Expired')).toBe('FAILED');
    expect(interpretKhaltiStatus('Failed')).toBe('FAILED');
  });

  it('holds everything else, including statuses we have never seen', () => {
    for (const status of [
      'Pending',
      'Initiated',
      'Refunded',
      'Partially Refunded',
      'Something new',
    ]) {
      expect(interpretKhaltiStatus(status)).toBe('UNSETTLED');
    }
  });
});
