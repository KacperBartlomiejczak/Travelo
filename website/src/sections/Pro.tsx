import { Icon } from '../components/Icon';
import { formatPrice, PRICES } from '../config';
import type { Dict } from '../i18n/pl';
import type { Lang } from '../i18n';

function List({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <h3 className="cmp-title">{title}</h3>
      <ul className="cmp-list">
        {items.map((t) => (
          <li key={t} className="cmp-item">
            <Icon name="check" size={18} className="cmp-check" />
            <span>{t}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Pro({ lang, dict }: { lang: Lang; dict: Dict }) {
  const p = dict.pro;
  const { currency, trip, monthly, yearly } = PRICES[lang];
  const free = [p.free1, p.free2, p.free3, p.free4, p.free5];
  const pro = [p.pro1, p.pro2, p.pro3, p.pro4];
  return (
    <section id="pro" className="wrap sec" aria-labelledby="pro-title">
      <div className="sec-head">
        <h2 id="pro-title" className="h-sec">
          {p.title}
        </h2>
        <p className="lead">{p.lead}</p>
      </div>
      <div className="tiers">
        <article className="card tier">
          <h3 className="tier-name">{p.trip}</h3>
          <p className="tier-price num">
            {formatPrice(trip, currency, lang)}
            <span className="tier-unit">{p.perTrip}</span>
          </p>
          <p className="tier-note">{p.tripNote}</p>
        </article>
        <article className="card tier">
          <h3 className="tier-name">{p.monthly}</h3>
          <p className="tier-price num">
            {formatPrice(monthly, currency, lang)}
            <span className="tier-unit">{p.perMonth}</span>
          </p>
        </article>
        <article className="card tier tier--best">
          <span className="tier-badge">{p.best}</span>
          <h3 className="tier-name">{p.yearly}</h3>
          <p className="tier-price num">
            {formatPrice(yearly, currency, lang)}
            <span className="tier-unit">{p.perYear}</span>
          </p>
          <p className="tier-note">{p.yearlyNote}</p>
        </article>
      </div>
      <div className="cmp">
        <List title={p.freeTitle} items={free} />
        <List title={p.proTitle} items={pro} />
      </div>
      <p className="pro-fine">{p.fine}</p>
    </section>
  );
}
