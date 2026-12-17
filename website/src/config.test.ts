import { describe, expect, it } from 'vitest';
import { PRICES, formatPrice, legalUrl } from './config';

const norm = (s: string) => s.replace(/[\u00A0\u202F]/g, ' ');

describe('legalUrl', () => {
  it.each(['privacy-policy', 'terms', 'delete-account'] as const)('%s', (doc) => {
    expect(legalUrl(doc, 'pl')).toBe(`https://kacperbartlomiejczak.github.io/Travelo/${doc}.pl.html`);
    expect(legalUrl(doc, 'en')).toBe(`https://kacperbartlomiejczak.github.io/Travelo/${doc}.en.html`);
  });
});

describe('formatPrice', () => {
  it('formats pl', () => {
    expect(norm(formatPrice(PRICES.pl.monthly, PRICES.pl.currency, 'pl'))).toBe('19,99 zł');
    expect(norm(formatPrice(PRICES.pl.yearly, PRICES.pl.currency, 'pl'))).toBe('99,99 zł');
  });
  it('formats en', () => {
    expect(norm(formatPrice(PRICES.en.monthly, PRICES.en.currency, 'en'))).toBe('€4.99');
    expect(norm(formatPrice(PRICES.en.yearly, PRICES.en.currency, 'en'))).toBe('€24.99');
  });
});
