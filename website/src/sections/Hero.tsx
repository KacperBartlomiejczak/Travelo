import { PhoneFrame } from '../components/PhoneFrame';
import { StoreBadge } from '../components/StoreBadge';
import { STORES } from '../config';
import { SHOTS } from '../screenshots';
import type { Dict } from '../i18n/pl';

const AVATARS = ['A', 'M', 'K'];

const Sparkle = () => (
  <svg className="fcard__icon" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 2l2.2 6.3L20 10l-5.8 1.7L12 18l-2.2-6.3L4 10l5.8-1.7L12 2zm7 12l1 2.9 2.9 1-2.9 1L19 22l-1-3.1-2.9-1 2.9-1L19 14z" />
  </svg>
);

const Plane = () => (
  <svg className="fcard__icon fcard__icon--plane" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5L21 16z" />
  </svg>
);

export function Hero({ dict }: { dict: Dict }) {
  const h = dict.hero;
  const c = h.cards;
  return (
    <section id="top" className="hero">
      <div className="container hero__inner">
        <p className="pill">
          <span className="pill__dot" aria-hidden="true" />
          {h.eyebrow}
        </p>
        <h1 className="hero__title">{h.title}</h1>
        <p className="hero__lead">{h.lead}</p>
        <div id="download" className="hero__badges">
          <StoreBadge store="googlePlay" url={STORES.googlePlay} dict={dict} />
          <StoreBadge store="appStore" url={STORES.appStore} dict={dict} />
        </div>
        <p className="hero__note">{h.badgesNote}</p>
        <div className="stage">
          <div className="stage__phone">
            <PhoneFrame {...SHOTS.home} alt={h.screenshotAlt} />
          </div>
          <div className="fcard fcard--friends">
            <div className="avatars" aria-hidden="true">
              {AVATARS.map((a) => (
                <span key={a} className="avatars__item">{a}</span>
              ))}
            </div>
            <p className="fcard__title">{c.friendsTitle}</p>
            <ul className="chips">
              {[c.interests.a, c.interests.b, c.interests.c].map((i) => (
                <li key={i} className="chip">{i}</li>
              ))}
            </ul>
          </div>
          <div className="fcard fcard--ai">
            <Sparkle />
            <p className="fcard__title">{c.aiTitle}</p>
            <p className="fcard__text">{c.aiText}</p>
          </div>
          <div className="fcard fcard--flight">
            <p className="fcard__route"><Plane />{c.flightRoute}</p>
            <p className="chip">{c.layover}</p>
          </div>
          <div className="fcard fcard--budget">
            <p className="fcard__text">{c.budgetLabel}</p>
            <p className="fcard__value">{c.budgetValue}</p>
            <div className="bar" aria-hidden="true"><span className="bar__fill" /></div>
            <p className="fcard__text">{c.offline}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
