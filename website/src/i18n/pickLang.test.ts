import { describe, expect, it } from 'vitest';
import { pickLang } from './pickLang';

const base = { query: null, stored: null, browser: [] as string[] };

describe('pickLang', () => {
  it('query beats stored and browser', () => {
    expect(pickLang({ query: 'en', stored: 'pl', browser: ['pl-PL'] })).toBe('en');
  });
  it('ignores unknown query', () => {
    expect(pickLang({ ...base, query: 'de', stored: 'pl' })).toBe('pl');
  });
  it('stored beats browser', () => {
    expect(pickLang({ ...base, stored: 'en', browser: ['pl-PL'] })).toBe('en');
  });
  it('uses browser primary subtag', () => {
    expect(pickLang({ ...base, browser: ['pl-PL'] })).toBe('pl');
    expect(pickLang({ ...base, browser: ['de-DE', 'pl'] })).toBe('pl');
  });
  it('falls back to en', () => {
    expect(pickLang({ ...base, browser: ['de-DE'] })).toBe('en');
    expect(pickLang(base)).toBe('en');
  });
  it('is case-insensitive for query', () => {
    expect(pickLang({ ...base, query: 'EN', browser: ['pl'] })).toBe('en');
  });
});
