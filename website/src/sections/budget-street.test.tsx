import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { dicts } from '../i18n';
import type { Lang } from '../i18n/pickLang';
import { SHOTS } from '../screenshots';
import { BudgetPlaces } from './BudgetPlaces';
import { OnTheGo } from './OnTheGo';

const imgs = (html: string) =>
  [...html.matchAll(/<img\b[^>]*>/g)].map(([tag]) => {
    const attr = (name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
    return { src: attr('src'), width: attr('width'), height: attr('height'), alt: attr('alt') };
  });

describe.each(['pl', 'en'] as Lang[])('BudgetPlaces and OnTheGo (%s)', (lang) => {
  const dict = dicts[lang];
  const budget = renderToStaticMarkup(<BudgetPlaces dict={dict} />);
  const street = renderToStaticMarkup(<OnTheGo dict={dict} />);

  it('BudgetPlaces shows the expenses and discover screenshots with size and alt from the data', () => {
    expect(budget).toContain('id="budget"');
    const b = dict.home.budget;
    expect(imgs(budget)).toEqual([
      { src: SHOTS.expenses.src, width: String(SHOTS.expenses.width), height: String(SHOTS.expenses.height), alt: b.budgetCard.alt },
      { src: SHOTS.discover.src, width: String(SHOTS.discover.width), height: String(SHOTS.discover.height), alt: b.placesCard.alt },
    ]);
  });
  it('OnTheGo has the flight demo, the import screenshot and the offline expense', () => {
    expect(street).toContain('id="street"');
    for (const part of ['09:30', '13:10', 'WAW', 'INN', 'OS 626', 'OS 905']) expect(street).toContain(part);
    const o = dict.home.onTheGo;
    expect(street).toContain(o.flightCard.layover);
    expect(street).toContain(o.offlineCard.pending);
    expect(imgs(street)).toEqual([
      { src: SHOTS.wizardFlights.src, width: String(SHOTS.wizardFlights.width), height: String(SHOTS.wizardFlights.height), alt: o.importCard.alt },
    ]);
  });
  it('each has one h2 and its cards are h3', () => {
    expect(budget.match(/<h2/g)).toHaveLength(1);
    expect(budget.match(/<h3/g)).toHaveLength(2);
    expect(street.match(/<h2/g)).toHaveLength(1);
    expect(street.match(/<h3/g)).toHaveLength(3);
  });
});
