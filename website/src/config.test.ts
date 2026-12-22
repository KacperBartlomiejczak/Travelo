import { describe, expect, it } from 'vitest';
import { PRICES, formatPrice, heroCta, legalUrl } from './config';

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

describe('heroCta', () => {
  it('points to the friends section while the app is not in any store', () => {
    expect(heroCta({ googlePlay: null, appStore: null })).toEqual({ key: 'see', href: '#friends' });
  });
  it('links to Google Play when it is set', () => {
    expect(heroCta({ googlePlay: 'https://play.example/app', appStore: null })).toEqual({
      key: 'get',
      href: 'https://play.example/app',
    });
  });
  it('prefers Google Play when both links are set', () => {
    expect(heroCta({ googlePlay: 'https://play.example/app', appStore: 'https://apps.example/app' })).toEqual({
      key: 'get',
      href: 'https://play.example/app',
    });
  });
  it('links to the App Store when it is the only one set', () => {
    expect(heroCta({ googlePlay: null, appStore: 'https://apps.example/app' })).toEqual({
      key: 'get',
      href: 'https://apps.example/app',
    });
  });
});
