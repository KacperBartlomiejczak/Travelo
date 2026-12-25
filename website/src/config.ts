import type { Lang } from './i18n';

export const SITE_URL = 'https://gettravelo.app';
export const CONTACT_EMAIL = 'kacperbartlomiejczak@proton.me';

// null = "coming soon" (app not in stores yet). Replace with store URLs at launch.
export const STORES: { googlePlay: string | null; appStore: string | null } = {
  googlePlay: null,
  appStore: null,
};

// The hero button: "get" once any store link is set, otherwise it scrolls to the friends section.
export function heroCta(stores: { googlePlay: string | null; appStore: string | null }) {
  const href = stores.googlePlay ?? stores.appStore;
  return href ? { key: 'get' as const, href } : { key: 'see' as const, href: '#friends' };
}

// Each language has its own URL; the root is Polish.
export const homePath = (lang: Lang) => (lang === 'pl' ? '/' : '/en/');

export type LegalDoc = 'privacy-policy' | 'terms' | 'delete-account';
export const legalUrl = (doc: LegalDoc, lang: Lang) => `${SITE_URL}/${doc}.${lang}`;

// Minor units (grosze / US cents).
export const PRICES = {
  pl: { currency: 'PLN', trip: 2000, monthly: 3000, yearly: 15000 },
  en: { currency: 'USD', trip: 599, monthly: 799, yearly: 3999 },
} as const;

export function formatPrice(minor: number, currency: string, lang: Lang): string {
  // en-US, so dollars read "$7.99" and not "US$7.99"; whole amounts lose their ",00"
  // shortcut: the TypeScript lib does not know trailingZeroDisplay yet, so the options type is widened by hand; older browsers ignore it and show "30,00 zł". Use plain NumberFormatOptions once the lib has it.
  const options: Intl.NumberFormatOptions & { trailingZeroDisplay: 'stripIfInteger' } = { style: 'currency', currency, trailingZeroDisplay: 'stripIfInteger' };
  return new Intl.NumberFormat(lang === 'pl' ? 'pl-PL' : 'en-US', options).format(minor / 100);
}
