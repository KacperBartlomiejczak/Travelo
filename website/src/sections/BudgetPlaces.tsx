import { ShotCrop } from '../components/ShotCrop';
import type { Dict } from '../i18n/pl';
import { SHOTS } from '../screenshots';

export function BudgetPlaces({ dict }: { dict: Dict }) {
  const b = dict.home.budget;
  const cards = [
    { shot: SHOTS.expenses, card: b.budgetCard },
    { shot: SHOTS.discover, card: b.placesCard },
  ];
  return (
    <section id="budget" className="wrap sec" aria-labelledby="budget-title">
      <div className="sec-head split">
        <h2 id="budget-title" className="h-sec">
          <span className="h-line">{b.title1}</span> <span className="h-line">{b.title2}</span>
        </h2>
        <p className="lead">{b.lead}</p>
      </div>
      <div className="duo">
        {cards.map(({ shot, card }) => (
          <article key={card.t} className="card feat">
            <ShotCrop shot={shot} alt={card.alt} />
            <div className="cap">
              <h3 className="card-h">{card.t}</h3>
              <p className="card-p">{card.d}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
