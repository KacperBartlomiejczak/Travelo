import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { dicts } from '../i18n';
import type { Lang } from '../i18n/pickLang';
import { SHOTS } from '../screenshots';
import { Features } from './Features';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
const imgs = (html: string) =>
  [...html.matchAll(/<img\b[^>]*>/g)].map(([tag]) => {
    const attr = (name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
    return { src: attr('src'), width: attr('width'), height: attr('height'), alt: attr('alt') };
  });
const shotOf = (s: { src: string; width: number; height: number }, alt: string) => ({ src: s.src, width: String(s.width), height: String(s.height), alt: esc(alt) });

describe.each(['pl', 'en'] as Lang[])('Features (%s)', (lang) => {
  const dict = dicts[lang];
  const f = dict.features;
  const html = renderToStaticMarkup(<Features dict={dict} />);

  it('is the #features section with one h2 and the intro', () => {
    expect(html).toContain('id="features"');
    expect(html.match(/<h2/g)).toHaveLength(1);
    expect(html).toContain(esc(f.title));
    expect(html).toContain(esc(f.intro));
  });
  it('shows the seven tiles as h3 with their titles and texts, in order', () => {
    const tiles = [f.flights, f.budget, f.discover, f.plan, f.friends, f.trips, f.photos];
    const headings = [...html.matchAll(/<h3[^>]*>(.*?)<\/h3>/g)].map((m) => (m[1] ?? '').replace(/<!-- -->|<[^>]+>/g, ''));
    // The plan title carries the AI badge, so its visible text is title and badge
    expect(headings).toEqual(tiles.map((t) => esc(t === f.plan ? `${t.t} ${f.plan.badge}` : t.t)));
    for (const t of tiles) expect(html).toContain(esc(t.d));
  });
  it('shows the five screenshots with size and alt from the data', () => {
    expect(imgs(html)).toEqual([
      shotOf(SHOTS.wizardFlights, f.flights.alt),
      shotOf(SHOTS.expenses, f.budget.alt),
      shotOf(SHOTS.discover, f.discover.alt),
      shotOf(SHOTS.plan, f.plan.alt),
      shotOf(SHOTS.sidePanel, f.trips.alt),
    ]);
  });
  it('labels the day plan with the AI badge inside the heading', () => {
    expect(html).toContain(esc(f.plan.badge));
  });
});
