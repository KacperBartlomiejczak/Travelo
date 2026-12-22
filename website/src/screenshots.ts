import type { Lang } from './i18n/pickLang';

// Single place for screenshot paths and pixel sizes, one set per language; swap files here when fresh ones land.
const jpg = (lang: Lang, name: string, height = 1777) => ({ src: `/screenshots/${lang}/${name}.jpg`, width: 800, height });
const png = (lang: Lang, name: string) => ({ src: `/screenshots/${lang}/${name}.png`, width: 1080, height: 2400 });

const set = (lang: Lang) => ({
  home: jpg(lang, 'home'),
  flights: jpg(lang, 'flights'),
  import: jpg(lang, 'import'),
  expenses: jpg(lang, 'expenses'),
  // Cropped above the first result card, so no place photo shows
  discover: jpg(lang, 'discover', 755),
  // The Polish plan screenshot does not exist yet: both languages use the English one (plan.jpg) until it does.
  plan: jpg(lang, 'plan'),
  sidePanel: png(lang, 'side-panel'),
});

export const SHOTS = { pl: set('pl'), en: set('en') };
