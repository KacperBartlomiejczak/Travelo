import { Logo } from '../components/Logo';
import { CONTACT_EMAIL, legalUrl, type LegalDoc } from '../config';
import type { Dict } from '../i18n/pl';
import type { Lang } from '../i18n/pickLang';

const DOCS: [LegalDoc, 'privacy' | 'terms' | 'deleteAccount'][] = [
  ['privacy-policy', 'privacy'],
  ['terms', 'terms'],
  ['delete-account', 'deleteAccount'],
];

export function Footer({ lang, dict }: { lang: Lang; dict: Dict }) {
  const f = dict.footer;
  return (
    <footer className="footer">
      <div className="container footer__inner">
        <div className="footer__brand">
          <Logo />
          <p className="footer__tagline">{f.tagline}</p>
        </div>
        <ul className="footer__links">
          {DOCS.map(([doc, key]) => (
            <li key={doc}>
              <a href={legalUrl(doc, lang)}>{f[key]}</a>
            </li>
          ))}
          <li>
            <a href={`mailto:${CONTACT_EMAIL}`}>{f.contact}</a>
          </li>
        </ul>
        <p className="footer__legal">
          © {new Date().getFullYear()} Travelo. {f.rights}
        </p>
      </div>
    </footer>
  );
}
