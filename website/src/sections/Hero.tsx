import { PhoneFrame } from '../components/PhoneFrame';
import { StoreBadge } from '../components/StoreBadge';
import { STORES } from '../config';
import type { Dict } from '../i18n/pl';

export function Hero({ dict }: { dict: Dict }) {
  const h = dict.hero;
  return (
    <section id="top" className="hero">
      <div className="container hero__inner">
        <div className="hero__copy">
          <p className="eyebrow">{h.eyebrow}</p>
          <h1 className="hero__title">{h.title}</h1>
          <p className="hero__lead">{h.lead}</p>
          <div id="download" className="hero__badges">
            <StoreBadge store="googlePlay" url={STORES.googlePlay} dict={dict} />
            <StoreBadge store="appStore" url={STORES.appStore} dict={dict} />
          </div>
          <p className="hero__note">{h.badgesNote}</p>
        </div>
        <div className="hero__media">
          <PhoneFrame src="/screenshots/home-details.png" alt={h.screenshotAlt} width={1080} height={2400} />
        </div>
      </div>
    </section>
  );
}
