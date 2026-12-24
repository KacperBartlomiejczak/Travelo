import type { Dict } from '../i18n/pl';

export function Why({ dict }: { dict: Dict }) {
  const w = dict.why;
  return (
    <section id="why" className="wrap sec" aria-labelledby="why-title">
      <div className="sec-head split">
        <h2 id="why-title" className="h-sec">
          {w.title}
        </h2>
        <p className="lead">{w.lead}</p>
      </div>
      <ul className="why-list">
        {[w.one, w.group, w.together].map((p) => (
          <li key={p.t}>
            <h3 className="cmp-title">{p.t}</h3>
            <p className="bento-text">{p.d}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
