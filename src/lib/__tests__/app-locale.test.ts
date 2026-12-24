import { toLocale } from '../app-locale';

describe('toLocale', () => {
  it.each([
    ['pl', 'pl'],
    ['pl-PL', 'pl'],
    ['en', 'en'],
    ['en-GB', 'en'],
    ['id', 'id'],
    ['id-ID', 'id'],
    ['de', 'en'],
    ['', 'en'],
  ])('maps %s to %s', (language, expected) => {
    expect(toLocale(language)).toBe(expected);
  });
});
