import { getLocales } from 'expo-localization';
import type { i18n as I18n } from 'i18next';

import { readLanguagePreference } from '@/data/preferences';
import { matchLines } from '@/features/plan/matchLines';
import type { PlanMatch } from '@/schemas';
import en from '../locales/en.json';
import pl from '../locales/pl.json';

jest.mock('expo-localization', () => ({ getLocales: jest.fn() }));
jest.mock('@/data/preferences', () => ({ readLanguagePreference: jest.fn(() => 'system') }));

const mockedRead = jest.mocked(readLanguagePreference);

const mockedGetLocales = jest.mocked(getLocales);

// Loads a fresh i18n instance as if the app started on a device with the given locale.
function loadI18nFor(languageTag: string, languageCode: string): I18n {
  mockedGetLocales.mockReturnValue([{ languageTag, languageCode } as ReturnType<typeof getLocales>[number]]);
  let instance: I18n | undefined;
  jest.isolateModules(() => {
    // Synchronous require is needed to re-evaluate the module per locale; Jest has no dynamic import here.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    instance = require('../index').default;
  });
  if (!instance) throw new Error('i18n was not loaded');
  return instance;
}

function keysOf(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([key, value]) =>
    typeof value === 'object' && value !== null ? keysOf(value, `${prefix}${key}.`) : [`${prefix}${key}`],
  );
}

describe('i18n', () => {
  beforeEach(() => mockedRead.mockReturnValue('system'));

  it('uses Polish on a Polish device', () => {
    const i18n = loadI18nFor('pl-PL', 'pl');
    expect(i18n.language).toBe('pl');
    expect(i18n.t('trips.empty.heading')).toBe('Czas zaplanować coś dobrego');
  });

  it('uses English on an English device', () => {
    const i18n = loadI18nFor('en-US', 'en');
    expect(i18n.language).toBe('en');
    expect(i18n.t('trips.empty.heading')).toBe('Time to plan something good');
  });

  it('falls back to English on an unsupported locale', () => {
    const i18n = loadI18nFor('de-DE', 'de');
    expect(i18n.language).toBe('en');
    expect(i18n.t('trips.empty.heading')).toBe('Time to plan something good');
  });

  it('has the same keys in Polish and English', () => {
    expect(keysOf(pl).sort()).toEqual(keysOf(en).sort());
  });

  // Keys left unused by the Alpine redesign (step 24.5, D39).
  it.each(['newTrip.budget.tripTotal', 'plan.result.travellers', 'tripMenu.title'])('has no unused key %s in either locale', (key) => {
    for (const locale of [pl, en]) expect(keysOf(locale).filter((k) => k === key || k.startsWith(`${key}_`))).toEqual([]);
  });
});

describe('i18n saved language (profile-settings step 7)', () => {
  it('a saved language wins over the device', () => {
    mockedRead.mockReturnValue('pl');
    expect(loadI18nFor('en-US', 'en').language).toBe('pl');
    mockedRead.mockReturnValue('en');
    expect(loadI18nFor('pl-PL', 'pl').language).toBe('en');
  });

  it('system goes back to the device language, English when unsupported', () => {
    mockedRead.mockReturnValue('system');
    expect(loadI18nFor('pl-PL', 'pl').language).toBe('pl');
    expect(loadI18nFor('de-DE', 'de').language).toBe('en');
  });
});

describe('i18n settings subscription keys (revenuecat step 4)', () => {
  const keys = ['pro.offline', 'subscription.title', 'subscription.offline', 'subscription.error'];

  it.each(keys)('has settings.%s in pl and en', (key) => {
    expect(keysOf(pl.settings)).toContain(key);
    expect(keysOf(en.settings)).toContain(key);
  });

  it('no longer has settings.pro.error (RevenueCat paywall gone, trip-pro 6b) or settings.pro.comingSoon', () => {
    expect(keysOf(pl.settings)).not.toContain('pro.error');
    expect(keysOf(en.settings)).not.toContain('pro.error');
    expect(keysOf(pl.settings)).not.toContain('pro.comingSoon');
    expect(keysOf(en.settings)).not.toContain('pro.comingSoon');
  });
});

describe('i18n profile upgrade keys', () => {
  const keys = [
    'pastTitle', 'pastLoading', 'pastEmpty', 'pastError', 'pastSolo', 'pastTripLabel', 'pastTripHint',
    'friendCode', 'friendCodeSpoken', 'shareCode', 'shareMessage', 'pro', 'proLabel',
  ];

  it.each(keys)('has profile.%s in pl and en', (key) => {
    expect(pl.profile).toHaveProperty(key);
    expect(en.profile).toHaveProperty(key);
  });

  it('pluralises pastFriends in Polish', () => {
    const i18n = loadI18nFor('pl-PL', 'pl');
    expect(i18n.t('profile.pastFriends', { count: 1 })).toBe('1 znajomy');
    expect(i18n.t('profile.pastFriends', { count: 2 })).toBe('2 znajomych');
    expect(i18n.t('profile.pastFriends', { count: 5 })).toBe('5 znajomych');
  });

  it('pluralises pastFriends in English', () => {
    const i18n = loadI18nFor('en-US', 'en');
    expect(i18n.t('profile.pastFriends', { count: 1 })).toBe('1 friend');
    expect(i18n.t('profile.pastFriends', { count: 2 })).toBe('2 friends');
  });

  it('interpolates the code in shareMessage', () => {
    expect(loadI18nFor('en-US', 'en').t('profile.shareMessage', { code: 'ABC123' })).toContain('ABC123');
    expect(loadI18nFor('pl-PL', 'pl').t('profile.shareMessage', { code: 'ABC123' })).toContain('ABC123');
  });
});

describe('i18n alpine-redesign copy (D19)', () => {
  it('has the thinking and airport field strings in both locales', () => {
    expect(en.ai.thinking).toBe('Thinking…');
    expect(pl.ai.thinking).toBe('Myślę…');
    expect(en.airportField.placeholder).toBe('Airport or city');
    expect(pl.airportField.placeholder).toBe('Lotnisko lub miasto');
    expect(en.airportField.noResultsHint).toBe('Try a city or a code like CGK.');
    expect(pl.airportField.noResultsHint).toBe('Wpisz miasto albo kod, np. CGK.');
  });
});

describe('i18n alpine-redesign wave-3 copy (D27)', () => {
  const copy: [string, string, string][] = [
    ['profile.friendCodeReady', 'Ready · friends who enter it get read-only access.', 'Gotowy · znajomi, którzy go wpiszą, dostaną dostęp tylko do odczytu.'],
    ['ai.suggestion', 'AI suggestion', 'Propozycja AI'],
    ['timeline.next', 'Next', 'Następny'],
    ['tripPhotos.galleryHint', 'Choose from your gallery', 'Wybierz z galerii'],
    ['tripMenu.editDetailsCaption', 'Rename the trip or pick a new cover', 'Zmień nazwę albo wybierz nową okładkę'],
    ['tripMenu.budgetCaptionShared', 'Now {{amount}} per day per person', 'Teraz {{amount}} dziennie na osobę'],
    ['tripMenu.budgetCaptionSeparate', 'A separate amount for each person', 'Osobna kwota dla każdego'],
    [
      'tripMenu.deleteCaption',
      "Removes flights, people, budget, plan, expenses and photos. You'll confirm first.",
      'Usuwa loty, osoby, budżet, plan, wydatki i zdjęcia. Najpierw potwierdzisz.',
    ],
  ];

  it.each(copy)('has %s in both locales', (key, enCopy, plCopy) => {
    expect(loadI18nFor('en-US', 'en').t(key, { skipInterpolation: true })).toBe(enCopy);
    expect(loadI18nFor('pl-PL', 'pl').t(key, { skipInterpolation: true })).toBe(plCopy);
  });

  it('pluralizes drawer.people with the organizer included', () => {
    const enT = loadI18nFor('en-US', 'en').t;
    const plT = loadI18nFor('pl-PL', 'pl').t;
    expect([1, 2, 5].map((count) => enT('drawer.people', { count }))).toEqual(['1 person', '2 people', '5 people']);
    expect([1, 2, 5].map((count) => plT('drawer.people', { count }))).toEqual(['1 osoba', '2 osoby', '5 osób']);
  });
});

describe('i18n alpine-redesign wave-4 copy (D30)', () => {
  const copy: [string, string, string][] = [
    ['home.metrics.duration', 'Duration', 'Długość'],
    ['home.metrics.travellers', 'Travellers', 'Podróżni'],
    ['home.metrics.dailyBudget', 'Daily budget', 'Budżet dzienny'],
    ['home.flightNonstop', 'nonstop', 'bez przesiadek'],
    ['home.flightVia', 'via {{airport}}', 'przez {{airport}}'],
    ['home.budgetTotal', 'Total trip budget', 'Budżet całej podróży'],
    [
      'home.budgetGroupDaily',
      '{{amount}} a day for the group · unspent money rolls over',
      '{{amount}} dziennie na grupę · niewydane pieniądze przechodzą dalej',
    ],
    ['home.travellersShared', '{{interest}} · {{count}} of {{total}} travellers', '{{interest}} · {{count}} z {{total}} podróżnych'],
    ['trips.empty.heading', 'Time to plan something good', 'Czas zaplanować coś dobrego'],
    ['trips.empty.description', 'Add your first trip and keep the plan in one place.', 'Dodaj pierwszą podróż i trzymaj plan w jednym miejscu.'],
    ['newTrip.flights.heading', 'Add your flights', 'Dodaj swoje loty'],
    ['newTrip.flights.hint', 'They set your trip dates and the first day of the plan.', 'Ustalą daty podróży i pierwszy dzień planu.'],
    ['newTrip.steps.flights', 'Flights', 'Loty'],
    ['newTrip.steps.friends', 'Friends', 'Znajomi'],
    ['newTrip.steps.budget', 'Budget', 'Budżet'],
    ['newTrip.steps.summary', 'Summary', 'Podsumowanie'],
    ['expenses.groupBudget', 'Group budget', 'Budżet grupy'],
    ['expenses.progress', '{{spent}} of {{total}} spent · day {{day}} of {{days}}', 'Wydano {{spent}} z {{total}} · dzień {{day}} z {{days}}'],
    ['expenses.nothingSpent', 'Nothing spent yet · {{amount}} a day for the group', 'Nic jeszcze nie wydano · {{amount}} dziennie na grupę'],
    ['expenses.today', 'Today · {{date}}', 'Dziś · {{date}}'],
    ['expenses.paidBy', 'Paid by {{name}}', 'Płatnik: {{name}}'],
    ['plan.result.basis', "From the travellers' interests", 'Na podstawie zainteresowań podróżnych'],
    ['plan.result.dayPill', 'Day {{n}} · {{date}}', 'Dzień {{n}} · {{date}}'],
    ['discover.cardLabel', 'AI suggestion {{n}} of {{total}}: {{name}}', 'Propozycja AI {{n}} z {{total}}: {{name}}'],
  ];

  it.each(copy)('has %s in both locales', (key, enCopy, plCopy) => {
    expect(loadI18nFor('en-US', 'en').t(key, { skipInterpolation: true })).toBe(enCopy);
    expect(loadI18nFor('pl-PL', 'pl').t(key, { skipInterpolation: true })).toBe(plCopy);
  });

  const plurals: [string, string[], string[]][] = [
    ['home.flightLegs', ['1 leg', '2 legs', '5 legs'], ['1 odcinek', '2 odcinki', '5 odcinków', '22 odcinki', '12 odcinków']],
    ['home.flightStops', ['1 stop', '2 stops', '5 stops'], ['1 przesiadka', '2 przesiadki', '5 przesiadek', '22 przesiadki', '12 przesiadek']],
    [
      'plan.result.aiCount',
      ['1 AI suggestion to review', '2 AI suggestions to review', '5 AI suggestions to review'],
      [
        '1 propozycja AI do przejrzenia',
        '2 propozycje AI do przejrzenia',
        '5 propozycji AI do przejrzenia',
        '22 propozycje AI do przejrzenia',
        '12 propozycji AI do przejrzenia',
      ],
    ],
  ];

  it.each(plurals)('pluralizes %s', (key, enCopy, plCopy) => {
    const enT = loadI18nFor('en-US', 'en').t;
    const plT = loadI18nFor('pl-PL', 'pl').t;
    expect([1, 2, 5].map((count) => enT(key, { count }))).toEqual(enCopy);
    expect([1, 2, 5, 22, 12].map((count) => plT(key, { count }))).toEqual(plCopy);
  });
});

describe('i18n alpine-redesign wave-5 copy (D36)', () => {
  const copy: [string, string, string][] = [
    ['newTrip.budget.forTrip', 'for the trip', 'na podróż'],
    ['newTrip.budget.breakdown', '{{amount}} × {{travellers}} × {{days}}', '{{amount}} × {{travellers}} × {{days}}'],
    ['newTrip.summary.routeReturn', '{{from}} → {{to}} · return', '{{from}} → {{to}} · w obie strony'],
    ['profile.interestsTitle', 'Your interests', 'Twoje zainteresowania'],
    ['profile.editInterests', 'Edit', 'Edytuj'],
    ['profile.pastSeeAll', 'See all', 'Zobacz wszystkie'],
    ['profile.pastTripMeta', '{{date}} · {{days}}', '{{date}} · {{days}}'],
    [
      'profile.stats.kmEarth',
      'Km flown · about {{times}}× around the Earth',
      'Przelecone km · ok. {{times}}× wokół Ziemi',
    ],
  ];

  it.each(copy)('has %s in both locales', (key, enCopy, plCopy) => {
    expect(loadI18nFor('en-US', 'en').t(key, { skipInterpolation: true })).toBe(enCopy);
    expect(loadI18nFor('pl-PL', 'pl').t(key, { skipInterpolation: true })).toBe(plCopy);
  });

  it('pluralizes newTrip.budget.travellers', () => {
    const enT = loadI18nFor('en-US', 'en').t;
    const plT = loadI18nFor('pl-PL', 'pl').t;
    expect([1, 2, 5].map((count) => enT('newTrip.budget.travellers', { count }))).toEqual([
      '1 traveller',
      '2 travellers',
      '5 travellers',
    ]);
    expect([1, 2, 5, 22, 12].map((count) => plT('newTrip.budget.travellers', { count }))).toEqual([
      '1 podróżny',
      '2 podróżnych',
      '5 podróżnych',
      '22 podróżnych',
      '12 podróżnych',
    ]);
  });
});

describe('i18n alpine-redesign wave-6 copy (D47)', () => {
  const copy: [string, string, string][] = [
    ['settings.section.preferences', 'Preferences', 'Preferencje'],
    ['settings.section.legal', 'Legal & app info', 'Prawne i informacje o aplikacji'],
    [
      'settings.deleteAccountCaption',
      "Deletes your account and the trips you organize. You'll confirm first.",
      'Usuwa konto i podróże, które organizujesz. Najpierw potwierdzisz.',
    ],
    ['settings.offlineMaps.title', 'Offline maps & cached trips', 'Mapy offline i zapisane podróże'],
    ['settings.offlineMaps.soon', 'Coming soon', 'Wkrótce'],
  ];

  it.each(copy)('has %s in both locales', (key, enCopy, plCopy) => {
    expect(loadI18nFor('en-US', 'en').t(key, { skipInterpolation: true })).toBe(enCopy);
    expect(loadI18nFor('pl-PL', 'pl').t(key, { skipInterpolation: true })).toBe(plCopy);
  });
});

describe('i18n plan match line (plan-offline step 4c)', () => {
  const groups: [PlanMatch['group'], string, string][] = [
    ['fun', 'rozrywkę', 'entertainment'],
    ['nature', 'naturę', 'nature'],
    ['culture', 'kulturę', 'culture'],
    ['food', 'jedzenie', 'food'],
    ['active', 'aktywny wypoczynek', 'being active'],
    ['relax', 'relaks, zakupy albo fotografię', 'relaxing, shopping or taking photos'],
  ];
  const line = (language: 'pl' | 'en', match?: PlanMatch) =>
    matchLines(loadI18nFor(`${language}-${language.toUpperCase()}`, language).t, match);

  it.each(groups)('names the %s group in pl and en', (group, plX, enX) => {
    expect(line('pl', { group, count: 3, total: 4 })).toEqual([`3 z 4 osób lubi ${plX}`]);
    expect(line('en', { group, count: 3, total: 4 })).toEqual([`3 of 4 people like ${enX}`]);
  });

  it.each([
    [1, 4, '1 z 4 osób lubi jedzenie', '1 of 4 people likes food'],
    [2, 2, '2 z 2 osób lubi jedzenie', '2 of 2 people like food'],
    [5, 5, '5 z 5 osób lubi jedzenie', '5 of 5 people like food'],
    [22, 25, '22 z 25 osób lubi jedzenie', '22 of 25 people like food'],
    [1, 1, 'Lubisz jedzenie', 'You like food'],
  ])('words %i of %i', (count, total, plCopy, enCopy) => {
    expect(line('pl', { group: 'food', count, total })).toEqual([plCopy]);
    expect(line('en', { group: 'food', count, total })).toEqual([enCopy]);
  });

  it.each(groups)('names the %s group on a solo trip', (group, plX, enX) => {
    expect(line('pl', { group, count: 1, total: 1 })).toEqual([`Lubisz ${plX}`]);
    expect(line('en', { group, count: 1, total: 1 })).toEqual([`You like ${enX}`]);
  });

  it('labels the avatars in pl and en', () => {
    expect(loadI18nFor('pl-PL', 'pl').t('plan.pickedFor')).toBe('Wybrane dla');
    expect(loadI18nFor('en-US', 'en').t('plan.pickedFor')).toBe('Picked for');
  });

  it('gives no line without a match', () => {
    expect(line('pl')).toBeUndefined();
  });
});

describe('i18n avatar group label (plan-offline step 4c)', () => {
  it('says who a place was picked for, in pl and en', () => {
    expect(loadI18nFor('pl-PL', 'pl').t('a11y.avatarGroup', { names: 'Ola' })).toBe('Wybrane dla: Ola');
    expect(loadI18nFor('en-US', 'en').t('a11y.avatarGroup', { names: 'Ola' })).toBe('Picked for: Ola');
  });
});
