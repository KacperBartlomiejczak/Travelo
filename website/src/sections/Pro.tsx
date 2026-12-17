import { formatPrice, PRICES } from '../config';
import type { Dict } from '../i18n/pl';
import type { Lang } from '../i18n/pickLang';

function Check() {
  return (
    <svg className="compare__check" width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path d="M3.5 9.5l3.5 3.5 7.5-8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Pro({ lang, dict }: { lang: Lang; dict: Dict }) {
  const p = dict.pro;
  const { currency, monthly, yearly } = PRICES[lang];
  const free = [p.free1, p.free2, p.free3, p.free4, p.free5];
  const pro = [p.pro1, p.pro2];
  const list = (items: string[]) => (
    <ul className="compare__list">
      {items.map((t) => (
        <li key={t} className="compare__item">
          <Check />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
  return (
    <section id="pro" className="section section--subtle">
      <div className="container">
        <h2 className="section__title">{p.title}</h2>
        <p className="section__lead">{p.lead}</p>
        <div className="plans">
          <div className="plan">
            <p className="plan__label">{p.monthly}</p>
            <p className="plan__price">
              {formatPrice(monthly, currency, lang)}
              <span className="plan__unit">{p.perMonth}</span>
            </p>
          </div>
          <div className="plan plan--best">
            <span className="plan__badge">{p.best}</span>
            <p className="plan__label">{p.yearly}</p>
            <p className="plan__price">
              {formatPrice(yearly, currency, lang)}
              <span className="plan__unit">{p.perYear}</span>
            </p>
            <p className="plan__note">{p.yearlyNote}</p>
          </div>
        </div>
        <div className="compare">
          <div>
            <h3 className="compare__title">{p.freeTitle}</h3>
            {list(free)}
          </div>
          <div>
            <h3 className="compare__title">{p.proTitle}</h3>
            {list(pro)}
          </div>
        </div>
        <p className="pro__fine">{p.fine}</p>
      </div>
    </section>
  );
}
