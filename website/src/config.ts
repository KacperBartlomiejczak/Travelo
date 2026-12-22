import type { Lang } from './i18n/pickLang';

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

export const LEGAL_BASE = 'https://kacperbartlomiejczak.github.io/Travelo';
export type LegalDoc = 'privacy-policy' | 'terms' | 'delete-account';
export const legalUrl = (doc: LegalDoc, lang: Lang) => `${LEGAL_BASE}/${doc}.${lang}.html`;

// Minor units (grosze / euro cents).
export const PRICES = {
  pl: { currency: 'PLN', monthly: 1999, yearly: 9999 },
  en: { currency: 'EUR', monthly: 499, yearly: 2499 },
} as const;

export function formatPrice(minor: number, currency: string, lang: Lang): string {
  return new Intl.NumberFormat(lang === 'pl' ? 'pl-PL' : 'en-IE', { style: 'currency', currency }).format(
    minor / 100,
  );
}
