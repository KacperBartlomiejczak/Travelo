export const pl = {
  meta: {
    title: 'Travelo — planer wyjazdów dla organizatora',
    description:
      'Zaplanuj wyjazd ze znajomymi w jednej aplikacji: loty z przesiadkami, budżet offline, miejsca i plan dnia. Tylko organizator potrzebuje aplikacji.',
  },
  nav: {
    how: 'Jak to działa',
    features: 'Funkcje',
    pro: 'PRO',
    faq: 'FAQ',
    cta: 'Pobierz',
    langLabel: 'Język',
    skip: 'Przejdź do treści',
  },
  hero: {
    eyebrow: 'Planer wyjazdów grupowych',
    title: 'Zaplanuj wyjazd ze znajomymi. Aplikacja jest tylko u Ciebie.',
    lead: 'Loty z przesiadkami, budżet i wydatki offline, miejsca dopasowane do zainteresowań grupy i plan każdego dnia. Znajomych dodajesz po imieniu, bez zakładania kont.',
    badgesNote: 'Aplikacja wkrótce w sklepach.',
    screenshotAlt: 'Ekran szczegółów wyjazdu w aplikacji Travelo',
  },
  stores: { comingSoon: 'Wkrótce', googlePlay: 'Google Play', appStore: 'App Store' },
  footer: {
    privacy: 'Polityka prywatności',
    terms: 'Regulamin',
    deleteAccount: 'Usuwanie konta',
    contact: 'Kontakt',
    rights: 'Wszelkie prawa zastrzeżone.',
    tagline: 'Planer wyjazdów dla organizatora.',
  },
};

export type DeepStringify<T> = { [K in keyof T]: T[K] extends string ? string : DeepStringify<T[K]> };
export type Dict = DeepStringify<typeof pl>;
