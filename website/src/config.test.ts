import { describe, expect, it } from 'vitest';
import { PRICES, formatPrice, heroCta, homePath, legalUrl } from './config';

const norm = (s: string) => s.replace(/[\u00A0\u202F]/g, ' ');

describe('legalUrl', () => {
  it.each(['privacy-policy', 'terms', 'delete-account'] as const)('%s', (doc) => {
    expect(legalUrl(doc, 'pl')).toBe(`https://gettravelo.app/${doc}.pl`);
    expect(legalUrl(doc, 'en')).toBe(`https://gettravelo.app/${doc}.en`);
  });
});

describe('formatPrice', () => {
  it('formats pl and strips empty decimals', () => {
    expect(norm(formatPrice(PRICES.pl.monthly, PRICES.pl.currency, 'pl'))).toBe('30 zł');
    expect(norm(formatPrice(PRICES.pl.yearly, PRICES.pl.currency, 'pl'))).toBe('150 zł');
    expect(norm(formatPrice(PRICES.pl.trip, PRICES.pl.currency, 'pl'))).toBe('20 zł');
  });
  it('formats en in dollars without a country prefix, keeping real decimals', () => {
    expect(norm(formatPrice(PRICES.en.monthly, PRICES.en.currency, 'en'))).toBe('$7.99');
    expect(norm(formatPrice(PRICES.en.yearly, PRICES.en.currency, 'en'))).toBe('$39.99');
    expect(norm(formatPrice(PRICES.en.trip, PRICES.en.currency, 'en'))).toBe('$5.99');
  });
  it('keeps the yearly note true: a year costs about 5 months', () => {
    expect(PRICES.pl.yearly / PRICES.pl.monthly).toBe(5);
    expect(Math.round(PRICES.en.yearly / PRICES.en.monthly)).toBe(5);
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

describe('homePath', () => {
  it('is / for pl and /en/ for en', () => {
    expect(homePath('pl')).toBe('/');
    expect(homePath('en')).toBe('/en/');
  });
});
