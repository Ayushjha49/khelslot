import { describe, expect, it } from 'vitest';

import { createCommandBudget } from './realtime.handlers.js';

describe('createCommandBudget', () => {
  it('allows `limit` commands per window, then refuses until the window ends', () => {
    let now = 0;
    const tryUse = createCommandBudget(2, 1000, () => now);
    expect([tryUse(), tryUse(), tryUse()]).toEqual([true, true, false]);

    now = 999;
    expect(tryUse()).toBe(false);
    now = 1000; // a new window
    expect([tryUse(), tryUse(), tryUse()]).toEqual([true, true, false]);
  });
});
