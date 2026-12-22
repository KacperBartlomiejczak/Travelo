import { useRef } from 'react';
import { Icon } from '../components/Icon';
import { Logo } from '../components/Logo';
import type { Dict } from '../i18n/pl';

const LINKS = [
  ['friends', 'friends'],
  ['suggestions', 'suggestions'],
  ['budget', 'budget'],
  ['street', 'onTheGo'],
] as const;

export function Header({ dict }: { dict: Dict }) {
  const n = dict.nav;
  const menu = useRef<HTMLDetailsElement>(null);
  const close = () => menu.current?.removeAttribute('open');
  return (
    <header className="wrap bar">
      <a className="skip" href="#main">
        {n.skip}
      </a>
      <a className="brand" href="#top" aria-label={n.home}>
        <Logo />
      </a>
      <nav className="links" aria-label={n.main}>
        {LINKS.map(([id, key]) => (
          <a key={id} href={`#${id}`}>
            {n[key]}
          </a>
        ))}
      </nav>
      <div className="bar-end">
        <a className="btn btn-primary btn-sm" href="#get">
          {n.cta}
        </a>
        <details className="menu" ref={menu} onKeyDown={(e) => e.key === 'Escape' && close()}>
          <summary className="icon-btn" aria-label={n.menu}>
            <Icon name="menu" size={24} />
          </summary>
          <nav aria-label={n.mobile}>
            {LINKS.map(([id, key]) => (
              <a key={id} href={`#${id}`} onClick={close}>
                {n[key]}
              </a>
            ))}
          </nav>
        </details>
      </div>
    </header>
  );
}
