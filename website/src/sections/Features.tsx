import type { ReactNode } from 'react';
import type { Dict } from '../i18n/pl';
import { SHOTS } from '../screenshots';

type Shot = (typeof SHOTS)[keyof typeof SHOTS];

const Icon = ({ d }: { d: string }) => (
  <span className="bento__icon" aria-hidden="true">
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  </span>
);

const ICONS = {
  flights: 'M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z',
  budget: 'M3 7h18v12H3zM3 7l3-4h12l3 4M16 13h2',
  discover: 'M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  plan: 'M12 3l2 5.5L19.5 10 14 12l-2 5.5L10 12 4.5 10 10 8.5z',
  friends: 'M16 11a3 3 0 1 0 0-6M8 11a3 3 0 1 0 0-6M2 20c0-3 3-5 6-5s6 2 6 5M15 15c3 0 7 1.5 7 5',
  trips: 'M4 6h16M4 12h16M4 18h10',
  photos: 'M3 7h4l2-3h6l2 3h4v13H3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
};

function Card({ cls, icon, title, text, badge, shot, alt, children }: {
  cls: string; icon: keyof typeof ICONS; title: string; text: string; badge?: string;
  shot?: Shot; alt?: string; children?: ReactNode;
}) {
  return (
    <article className={`bento ${cls}`}>
      <div className="bento__copy">
        <Icon d={ICONS[icon]} />
        <h3 className="bento__title">
          {title}
          {badge && <span className="feature__ai">{badge}</span>}
        </h3>
        <p className="bento__text">{text}</p>
        {children}
      </div>
      {shot && (
        <div className="bento__media">
          <img className="bento__img" src={shot.src} alt={alt} width={shot.width} height={shot.height} loading="lazy" decoding="async" />
        </div>
      )}
    </article>
  );
}

export function Features({ dict }: { dict: Dict }) {
  const f = dict.features;
  const i = dict.hero.cards.interests;
  return (
    <section id="features" className="section section--subtle">
      <div className="container">
        <h2 className="section__title section__title--center">{f.title}</h2>
        <p className="section__lead section__lead--center">{f.intro}</p>
        <div className="bento-grid">
          <Card cls="bento--wide" icon="flights" title={f.flights.t} text={f.flights.d} shot={SHOTS.wizardFlights} alt={f.flights.alt} />
          <Card cls="" icon="budget" title={f.budget.t} text={f.budget.d} shot={SHOTS.expenses} alt={f.budget.alt} />
          <Card cls="" icon="discover" title={f.discover.t} text={f.discover.d} shot={SHOTS.discover} alt={f.discover.alt} />
          <Card cls="bento--wide" icon="plan" title={f.plan.t} text={f.plan.d} badge={f.plan.badge} shot={SHOTS.plan} alt={f.plan.alt} />
          <Card cls="bento--small" icon="friends" title={f.friends.t} text={f.friends.d}>
            <ul className="chips">
              {[i.a, i.b, i.c].map((x) => <li key={x} className="chip">{x}</li>)}
            </ul>
          </Card>
          <Card cls="bento--small" icon="trips" title={f.trips.t} text={f.trips.d} shot={SHOTS.sidePanel} alt={f.trips.alt} />
          <Card cls="bento--small" icon="photos" title={f.photos.t} text={f.photos.d}>
            <div className="tiles" aria-hidden="true">
              <span className="tiles__item" />
              <span className="tiles__item tiles__item--soft" />
              <span className="tiles__item tiles__item--glyph">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11zM3 3l18 18" />
                </svg>
              </span>
            </div>
          </Card>
        </div>
      </div>
    </section>
  );
}
