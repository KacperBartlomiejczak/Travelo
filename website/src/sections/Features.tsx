import type { ReactNode } from 'react';
import { Icon, type IconName } from '../components/Icon';
import type { Dict } from '../i18n/pl';
import { SHOTS } from '../screenshots';

type Shot = (typeof SHOTS)[keyof typeof SHOTS];

type CardProps = {
  wide?: boolean;
  icon: IconName;
  title: string;
  text: string;
  badge?: string;
  shot?: Shot;
  alt?: string;
  children?: ReactNode;
};

// The badge stays glued to the last word of the title, so it never wraps alone onto its own line
function Title({ title, badge }: { title: string; badge?: string }) {
  if (!badge) return <>{title}</>;
  const cut = title.lastIndexOf(' ') + 1;
  return (
    <>
      {title.slice(0, cut)}
      <span className="nowrap">
        {title.slice(cut)}{' '}
        <span className="bento-ai">{badge}</span>
      </span>
    </>
  );
}

function Card({ wide, icon, title, text, badge, shot, alt, children }: CardProps) {
  return (
    <article className={wide ? 'bento bento--wide' : 'bento'}>
      <div className="bento-copy">
        <span className="bento-icon">
          <Icon name={icon} size={22} />
        </span>
        <h3 className="tile-h bento-title">
          <Title title={title} badge={badge} />
        </h3>
        <p className="bento-text">{text}</p>
        {children}
      </div>
      {shot && (
        <div className="bento-media">
          <img src={shot.src} alt={alt} width={shot.width} height={shot.height} loading="lazy" decoding="async" />
        </div>
      )}
    </article>
  );
}

export function Features({ dict }: { dict: Dict }) {
  const f = dict.features;
  const { groups, tags } = dict.home.friends;
  return (
    <section id="features" className="wrap sec" aria-labelledby="features-title">
      <div className="sec-head centered">
        <h2 id="features-title" className="h-sec">
          {f.title}
        </h2>
        <p className="lead">{f.intro}</p>
      </div>
      <div className="bento-grid">
        <Card wide icon="plane" title={f.flights.t} text={f.flights.d} shot={SHOTS.wizardFlights} alt={f.flights.alt} />
        <Card icon="budget" title={f.budget.t} text={f.budget.d} shot={SHOTS.expenses} alt={f.budget.alt} />
        <Card icon="pin" title={f.discover.t} text={f.discover.d} shot={SHOTS.discover} alt={f.discover.alt} />
        <Card wide icon="spark" title={f.plan.t} text={f.plan.d} badge={f.plan.badge} shot={SHOTS.plan} alt={f.plan.alt} />
        <Card icon="users" title={f.friends.t} text={f.friends.d}>
          <ul className="chips">
            {[tags.museums, groups.food, groups.nature].map((x) => (
              <li key={x} className="chip">
                {x}
              </li>
            ))}
          </ul>
        </Card>
        <Card icon="trips" title={f.trips.t} text={f.trips.d} shot={SHOTS.sidePanel} alt={f.trips.alt} />
        <Card icon="photos" title={f.photos.t} text={f.photos.d}>
          <div className="tiles" aria-hidden="true">
            <span className="tiles-item" />
            <span className="tiles-item tiles-item--soft" />
            <span className="tiles-item tiles-item--glyph">
              <Icon name="noLocation" size={22} />
            </span>
          </div>
        </Card>
      </div>
    </section>
  );
}
