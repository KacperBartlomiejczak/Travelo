import { Fragment } from 'react';
import { Icon } from '../components/Icon';
import { STORES, heroCta } from '../config';
import { splitHeadline } from '../headline';
import { SHOTS } from '../screenshots';
import type { Dict } from '../i18n/pl';
import type { Lang } from '../i18n/pickLang';

export function Hero({ lang, dict }: { lang: Lang; dict: Dict }) {
  const h = dict.home.hero;
  const cta = heroCta(STORES);
  const external = cta.key === 'get';
  const lines = [h.line1, h.line2, h.line3];
  return (
    <section id="top" className="wrap hero" aria-label={dict.hero.eyebrow}>
      <div className="hero-copy">
        <h1 className="h-hero">
          {lines.map((line, i) => (
            <Fragment key={i}>
              {/* the outer span is the mask of the line, the inner one rises through it */}
              <span>
                <span>
                  {splitHeadline(line).map((p, j) => (p.em ? <em key={j}>{p.text}</em> : p.text))}
                  {i === lines.length - 1 && (
                    <i className="h-badge" aria-hidden="true">
                      <Icon name="check" size={24} strokeWidth={3} />
                    </i>
                  )}
                </span>
              </span>
              {/* a real space between the block lines, so the accessible name reads "grupa, jeden" */}
              {i < lines.length - 1 && ' '}
            </Fragment>
          ))}
        </h1>
        <div className="cta-row">
          <a
            className="btn btn-primary cta"
            href={cta.href}
            {...(external ? { target: '_blank', rel: 'noopener' } : {})}
          >
            {dict.home.cta[cta.key]}
            <Icon name={external ? 'out' : 'right'} />
          </a>
          <p>{h.lead}</p>
        </div>
      </div>
      <div className="stage">
        <div className="stage-photo">
          <img src="/covers/mountains.jpg" alt="" width={1200} height={800} fetchPriority="high" decoding="async" />
        </div>
        <div className="lp-phone">
          <div className="phone-move">
            <span className="phone-key" aria-hidden="true" />
            <span className="phone-key phone-key--b" aria-hidden="true" />
            <span className="phone-key phone-key--power" aria-hidden="true" />
            <div className="phone-body">
              <div className="phone-screen">
                <img {...SHOTS[lang].home} alt={dict.hero.screenshotAlt} loading="eager" decoding="async" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
