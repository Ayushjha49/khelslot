import { describe, expect, it } from 'vitest';

import { slugify } from './slugify.js';

describe('slugify', () => {
  it('lowercases and joins words with hyphens', () => {
    expect(slugify('Baneshwor Futsal Arena')).toBe('baneshwor-futsal-arena');
  });

  it('trims spaces and drops punctuation at the edges', () => {
    expect(slugify('  Kalanki Kick-Off Futsal!! ')).toBe('kalanki-kick-off-futsal');
  });

  it('collapses any run of separators into one hyphen', () => {
    expect(slugify('Court   A -- & -- B')).toBe('court-a-b');
  });

  it('keeps digits', () => {
    expect(slugify('Futsal 360')).toBe('futsal-360');
  });

  it("drops characters that aren't a-z or 0-9, like accents and apostrophes", () => {
    expect(slugify("Ram's Café")).toBe('ram-s-caf');
  });

  it('returns an empty string when nothing usable is left', () => {
    expect(slugify('फुटसल')).toBe('');
    expect(slugify('   !!! ')).toBe('');
  });
});
