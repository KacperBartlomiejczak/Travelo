import { CONTACT_EMAIL, homePath, legalUrl, type LegalDoc } from '../config';
import type { Dict } from '../i18n/pl';
import type { Lang } from '../i18n';

const DOCS: [LegalDoc, 'privacy' | 'terms' | 'deleteAccount'][] = [
  ['privacy-policy', 'privacy'],
  ['terms', 'terms'],
  ['delete-account', 'deleteAccount'],
];
const LANGS: Lang[] = ['pl', 'en'];

type Props = { lang: Lang; dict: Dict };

export function Footer({ lang, dict }: Props) {
  const f = dict.footer;
  return (
    <footer>
      <div className="wrap foot">
        {/* The page is built once, so the year can differ from the browser's before the next build. */}
        <span className="num" suppressHydrationWarning>
          {`© ${new Date().getFullYear()} Travelo`}
        </span>
        <nav aria-label={dict.home.footer.legal} className="foot-links">
          {DOCS.map(([doc, key]) => (
            <a key={doc} href={legalUrl(doc, lang)} target="_blank" rel="noopener">
              {f[key]}
            </a>
          ))}
          <a href={`mailto:${CONTACT_EMAIL}`}>{f.contact}</a>
        </nav>
        <div className="foot-lang" role="group" aria-label={dict.nav.langLabel}>
          {LANGS.map((l) => (
            <a key={l} href={homePath(l)} lang={l} hrefLang={l} aria-current={lang === l ? 'page' : undefined}>
              {l.toUpperCase()}
            </a>
          ))}
        </div>
      </div>
      <div className="giant" aria-hidden="true">
        <span>Travelo</span>
      </div>
    </footer>
  );
}
