import { useState } from 'react';
import { Icon, type IconName } from '../components/Icon';
import type { Dict } from '../i18n/pl';

const CHIPS = [
  [['food', 'street_food'], ['culture', 'museums']],
  [['nature', 'mountains_hiking'], ['chill', 'photography']],
  [['nightlife', 'concerts_festivals'], ['adventure', 'cycling']],
] as const;
const HL: { key: 'expenses' | 'flights' | 'codes'; icon: IconName }[] = [
  { key: 'expenses', icon: 'offline' },
  { key: 'flights', icon: 'plane' },
  { key: 'codes', icon: 'users' },
];

export function Strip({ dict }: { dict: Dict }) {
  const s = dict.home.highlights;
  const tags = dict.home.friends.tags;
  const [on, setOn] = useState(0);
  return (
    <section className="strip" aria-label={s.title}>
      <div className="tile tile-1">
        <div className="copy">
          <h2 className="tile-h">{s.title}</h2>
          <a className="ulink" href="#friends">
            {dict.home.cta.see}
          </a>
        </div>
        <div className="tchips" aria-hidden="true">
          {CHIPS.map((row, i) => (
            <div key={i}>
              {row.map(([tone, tag]) => (
                <span key={tag} className={`tchip ${tone}`}>
                  <Icon name="check" size={14} />
                  {tags[tag]}
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="tile tile-2">
        <div className="hls" aria-live="polite">
          {HL.map(({ key, icon }, i) => (
            <div key={key} className="hl" data-on={on === i}>
              <span className="hl-i">
                <Icon name={icon} size={22} />
              </span>
              <p>
                <b>{s[key].t}</b>
                <span>{s[key].d}</span>
              </p>
            </div>
          ))}
        </div>
        <div className="dashes" role="group" aria-label={s.title}>
          {HL.map(({ key }, i) => (
            <button key={key} type="button" aria-label={s[key].t} aria-pressed={on === i} onClick={() => setOn(i)}>
              <i />
            </button>
          ))}
        </div>
      </div>
      <div className="tile tile-3">
        <div className="avs" aria-hidden="true">
          {['A', 'M', 'O'].map((a) => (
            <span key={a} className="av">
              {a}
            </span>
          ))}
        </div>
        <div className="t3-copy">
          <strong>{s.groupSize}</strong>
          <span>{s.groupSizeNote}</span>
        </div>
      </div>
    </section>
  );
}
