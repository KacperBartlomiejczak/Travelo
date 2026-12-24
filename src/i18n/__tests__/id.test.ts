import { getLocales } from 'expo-localization';
import type { i18n as I18n } from 'i18next';

import { readLanguagePreference } from '@/data/preferences';
import en from '../locales/en.json';
import id from '../locales/id.json';

jest.mock('expo-localization', () => ({ getLocales: jest.fn() }));
jest.mock('@/data/preferences', () => ({ readLanguagePreference: jest.fn(() => 'system') }));

const mockedRead = jest.mocked(readLanguagePreference);
const mockedGetLocales = jest.mocked(getLocales);

function loadI18nFor(languageCode: string, preference: ReturnType<typeof readLanguagePreference> = 'system'): I18n {
  mockedRead.mockReturnValue(preference);
  mockedGetLocales.mockReturnValue([{ languageTag: languageCode, languageCode } as ReturnType<typeof getLocales>[number]]);
  let instance: I18n | undefined;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    instance = require('../index').default;
  });
  if (!instance) throw new Error('i18n was not loaded');
  return instance;
}

function flatten(obj: object, prefix = ''): [string, string][] {
  return Object.entries(obj).flatMap(([key, value]): [string, string][] =>
    typeof value === 'object' && value !== null ? flatten(value, `${prefix}${key}.`) : [[`${prefix}${key}`, String(value)]],
  );
}

const enEntries = flatten(en).filter(([key]) => !key.startsWith('legal.'));
// Indonesian has only the `other` plural category.
const expectedKeys = enEntries.map(([key]) => key).filter((key) => !key.endsWith('_one') && !/_(few|many)$/.test(key));
const idEntries = flatten(id);
const idMap = new Map(idEntries);
const vars = (text: string) => [...new Set(text.match(/{{\s*\w+\s*}}/g) ?? [])].sort();

describe('id dictionary', () => {
  it('has exactly the English keys, except legal and the non-other plural forms', () => {
    const actual = idEntries.map(([key]) => key);
    expect({
      missing: expectedKeys.filter((key) => !idMap.has(key)),
      extra: actual.filter((key) => !expectedKeys.includes(key)),
    }).toEqual({ missing: [], extra: [] });
  });

  it('has no legal section yet (English fallback until the legal step)', () => {
    expect(id).not.toHaveProperty('legal');
  });

  it('never uses few/many plural forms', () => {
    expect(idEntries.map(([key]) => key).filter((key) => /_(one|few|many)$/.test(key))).toEqual([]);
  });

  it('keeps the same {{variables}} as English and has no empty strings', () => {
    const enMap = new Map(enEntries);
    const problems = idEntries.flatMap(([key, text]) => {
      const source = enMap.get(key) ?? enMap.get(key.replace(/_other$/, '_one'));
      const issues: string[] = [];
      if (text.trim() === '') issues.push(`${key}: empty`);
      if (source !== undefined && vars(text).join() !== vars(source).join()) issues.push(`${key}: variables differ`);
      return issues;
    });
    expect(problems).toEqual([]);
  });

  it('never uses informal "kamu" (the app says "Anda")', () => {
    expect(idEntries.filter(([, text]) => /\bkamu\b/i.test(text)).map(([key]) => key)).toEqual([]);
  });
});

describe('id language detection', () => {
  it('uses Indonesian on an Indonesian phone', () => {
    const i18n = loadI18nFor('id');
    expect(i18n.language).toBe('id');
    expect(i18n.t('trips.create')).toBe(id.trips.create);
  });

  it('uses Indonesian when Android reports the legacy code "in"', () => {
    expect(loadI18nFor('in').language).toBe('id');
  });

  it('a saved Indonesian choice wins over the phone', () => {
    expect(loadI18nFor('en', 'id').language).toBe('id');
  });

  it('still falls back to English on an unknown language', () => {
    expect(loadI18nFor('de').language).toBe('en');
  });

  it('uses _other for every count', () => {
    const { t } = loadI18nFor('id');
    expect([1, 5].map((count) => t('drawer.people', { count }))).toEqual(['1 orang', '5 orang']);
  });

  it('falls back to English legal texts for now', () => {
    const i18n = loadI18nFor('id');
    expect(i18n.t('legal.privacy.title')).toBe(en.legal.privacy.title);
  });
});
