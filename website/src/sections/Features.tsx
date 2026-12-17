import { PhoneFrame } from '../components/PhoneFrame';
import type { Dict } from '../i18n/pl';
import { SHOTS } from '../screenshots';

const ROWS = [
  ['flights', 'wizardFlights'],
  ['budget', 'expenses'],
  ['discover', 'discover'],
  ['plan', 'plan'],
] as const;

export function Features({ dict }: { dict: Dict }) {
  const f = dict.features;
  return (
    <section id="features" className="section section--subtle">
      <div className="container">
        <h2 className="section__title">{f.title}</h2>
        <p className="section__lead">{f.intro}</p>
        <div className="feature-list">
          {ROWS.map(([k, shot]) => (
            <article key={k} className="feature">
              <div className="feature__copy">
                <h3 className="feature__title">
                  {f[k].t}
                  {k === 'plan' && <span className="feature__ai">{f.plan.badge}</span>}
                </h3>
                <p className="feature__text">{f[k].d}</p>
              </div>
              <div className="feature__media">
                <PhoneFrame {...SHOTS[shot]} alt={f[k].alt} lazy />
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
