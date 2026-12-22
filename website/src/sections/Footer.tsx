import { CONTACT_EMAIL, legalUrl, type LegalDoc } from '../config';
import type { Dict } from '../i18n/pl';
import type { Lang } from '../i18n/pickLang';

const DOCS: [LegalDoc, 'privacy' | 'terms' | 'deleteAccount'][] = [
  ['privacy-policy', 'privacy'],
  ['terms', 'terms'],
  ['delete-account', 'deleteAccount'],
];
const LANGS: Lang[] = ['pl', 'en'];

type Props = { lang: Lang; setLang: (l: Lang) => void; dict: Dict };

export function Footer({ lang, setLang, dict }: Props) {
  const f = dict.footer;
  return (
    <footer>
      <div className="wrap foot">
        <span className="num">
          © {new Date().getFullYear()} Travelo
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
            <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => setLang(l)}>
              {l.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      <div className="giant" aria-hidden="true">
        <span>Travelo</span>
      </div>
    </footer>
  );
}
