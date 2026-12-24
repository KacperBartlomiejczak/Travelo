import type { Lang } from './i18n/pickLang';

// Single place for screenshot paths and pixel sizes, one set per language; swap files here when fresh ones land.
const jpg = (lang: Lang, name: string, height = 1739) => ({ src: `/screenshots/${lang}/${name}.jpg`, width: 800, height });

const set = (lang: Lang) => ({
  // iOS shots with demo data, 800x1739
  home: jpg(lang, 'home'),
  sidePanel: jpg(lang, 'side-panel'),
  flights: jpg(lang, 'flights'),
  import: jpg(lang, 'import'),
  expenses: jpg(lang, 'expenses'),
  // Still from Android. Cropped above the first result card, so no place photo shows
  discover: jpg(lang, 'discover', 755),
  // Still from Android. The Polish plan screenshot does not exist yet: both languages use the English one (plan.jpg) until it does.
  plan: jpg(lang, 'plan', 1777),
});

export const SHOTS = { pl: set('pl'), en: set('en') };
