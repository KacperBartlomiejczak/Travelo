import type { Dict } from '../i18n/pl';

const KEYS = ['one', 'two', 'three'] as const;

export function HowItWorks({ dict }: { dict: Dict }) {
  const h = dict.how;
  return (
    <section id="how" className="section">
      <div className="container">
        <h2 className="section__title">{h.title}</h2>
        <ol className="steps">
          {KEYS.map((k, i) => (
            <li key={k} className="step">
              <span className="step__num">{String(i + 1).padStart(2, '0')}</span>
              <h3 className="step__title">{h[k].t}</h3>
              <p className="step__text">{h[k].d}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
