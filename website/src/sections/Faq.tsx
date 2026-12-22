import { legalUrl } from '../config';
import type { Dict } from '../i18n/pl';
import type { Lang } from '../i18n/pickLang';

const KEYS = ['q1', 'q2', 'q3', 'q4', 'q5'] as const;

function Item({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <details className="faq__item" name="faq">
      <summary className="faq__q">
        <span>{q}</span>
        <svg className="faq__chevron" width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M5 8l5 5 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </summary>
      <p className="faq__a">{children}</p>
    </details>
  );
}

export function Faq({ lang, dict }: { lang: Lang; dict: Dict }) {
  const f = dict.faq;
  return (
    <section id="faq" className="wrap sec" aria-labelledby="faq-title">
      <div className="sec-head">
        <h2 id="faq-title" className="h-sec">
          {f.title}
        </h2>
      </div>
      <div className="faq__list">
        {KEYS.map((k) => (
          <Item key={k} q={f[k].q}>
            {f[k].a}
          </Item>
        ))}
        <Item q={f.q6.q}>
          {f.q6.a} <a href={legalUrl('delete-account', lang)}>{f.q6.link}</a>
        </Item>
      </div>
    </section>
  );
}
