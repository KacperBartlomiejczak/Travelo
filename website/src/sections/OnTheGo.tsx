import { Icon } from '../components/Icon';
import { ShotCrop } from '../components/ShotCrop';
import type { Dict } from '../i18n/pl';
import { SHOTS } from '../screenshots';

// Demo data: the same example trip as the rest of the page (Warsaw to Innsbruck via Vienna)
const FLIGHT = {
  from: { time: '09:30', code: 'WAW' },
  to: { time: '13:10', code: 'INN' },
  numbers: 'OS 626 · OS 905',
};
const EXPENSE_AMOUNT = '148 EUR';

export function OnTheGo({ dict }: { dict: Dict }) {
  const o = dict.home.onTheGo;
  const off = o.offlineCard;
  return (
    <section id="street" className="wrap sec" aria-labelledby="street-title">
      <div className="sec-head">
        <h2 id="street-title" className="h-sec h-sec--narrow">
          {o.title}
        </h2>
      </div>
      <div className="street">
        <article className="card feat street-wide">
          <div className="dir-top num">
            <span>{o.flightCard.leg}</span>
            <span>{FLIGHT.numbers}</span>
          </div>
          <div className="glance">
            <div>
              <span className="big-time num">{FLIGHT.from.time}</span>
              <span className="airport">{FLIGHT.from.code}</span>
            </div>
            <span className="dir-line" aria-hidden="true">
              <i />
              <Icon name="plane" size={24} className="dir-plane" />
              <i />
            </span>
            <div className="glance-end">
              <span className="big-time num">{FLIGHT.to.time}</span>
              <span className="airport">{FLIGHT.to.code}</span>
            </div>
          </div>
          <span className="lay">
            <Icon name="clock" />
            {o.flightCard.layover}
          </span>
          <div className="cap">
            <h3 className="card-h">{o.flightCard.t}</h3>
            <p className="card-p">{o.flightCard.d}</p>
          </div>
        </article>
        <article className="card feat">
          <ShotCrop shot={SHOTS.wizardFlights} alt={o.importCard.alt} />
          <div className="cap">
            <h3 className="card-h">{o.importCard.t}</h3>
            <p className="card-p">{o.importCard.d}</p>
          </div>
        </article>
        <article className="card feat">
          <div className="offline-demo">
            <div className="exp">
              <span className="ico">
                <Icon name="ticket" />
              </span>
              <div className="exp-t">
                <span className="exp-name">{off.expense}</span>
                <span className="d-caption d-muted">{off.meta}</span>
              </div>
              <span className="exp-name num">{EXPENSE_AMOUNT}</span>
            </div>
            <span className="pending d-body d-muted">
              <Icon name="pending" size={16} />
              {off.pending}
            </span>
            <div className="offline">
              <Icon name="offline" />
              <p className="d-body">{off.note}</p>
            </div>
          </div>
          <div className="cap">
            <h3 className="card-h">{off.t}</h3>
            <p className="card-p">{off.d}</p>
          </div>
        </article>
      </div>
    </section>
  );
}
