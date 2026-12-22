import { StoreBadge } from '../components/StoreBadge';
import { STORES } from '../config';
import type { Dict } from '../i18n/pl';

export function Closing({ dict }: { dict: Dict }) {
  const c = dict.home.closing;
  return (
    <section id="get" className="wrap sec" aria-label={c.aria}>
      <div className="close">
        <img src="/covers/beach.jpg" alt="" width={1440} height={960} loading="lazy" decoding="async" />
        <div className="scrim" aria-hidden="true" />
        <div className="close-copy">
          <div className="close-text">
            <h2 className="h-sec">{c.title}</h2>
            <p>{c.lead}</p>
          </div>
          <div className="stores">
            <StoreBadge store="googlePlay" url={STORES.googlePlay} dict={dict} />
            <StoreBadge store="appStore" url={STORES.appStore} dict={dict} />
          </div>
        </div>
      </div>
    </section>
  );
}
