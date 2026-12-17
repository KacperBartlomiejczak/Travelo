import { Logo } from '../components/Logo';
import type { Dict } from '../i18n/pl';
import type { Lang } from '../i18n/pickLang';

type Props = { lang: Lang; setLang: (l: Lang) => void; dict: Dict };

const LINKS = ['how', 'features', 'pro', 'faq'] as const;

export function Header({ lang, setLang, dict }: Props) {
  return (
    <header className="header">
      <a className="skip" href="#main">
        {dict.nav.skip}
      </a>
      <div className="container header__inner">
        <a className="header__logo" href="#top">
          <Logo />
        </a>
        <nav className="header__nav">
          {LINKS.map((k) => (
            <a key={k} className="header__link" href={`#${k}`}>
              {dict.nav[k]}
            </a>
          ))}
        </nav>
        <div className="header__actions">
          <div className="seg" role="group" aria-label={dict.nav.langLabel}>
            {(['pl', 'en'] as const).map((l) => (
              <button key={l} type="button" className="seg__btn" aria-pressed={lang === l} onClick={() => setLang(l)}>
                {l.toUpperCase()}
              </button>
            ))}
          </div>
          <a className="btn btn--primary" href="#download">
            {dict.nav.cta}
          </a>
        </div>
      </div>
    </header>
  );
}
