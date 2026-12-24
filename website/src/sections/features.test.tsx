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
  const html = renderToStaticMarkup(<Features lang={lang} dict={dict} />);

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
  it('shows the six screenshots of the current language with size and alt from the data', () => {
    const shots = SHOTS[lang];
    expect(imgs(html)).toEqual([
      shotOf(shots.import, f.flights.altImport),
      shotOf(shots.flights, f.flights.alt),
      shotOf(shots.expenses, f.budget.alt),
      shotOf(shots.discover, f.discover.alt),
      shotOf(shots.plan, f.plan.alt),
      shotOf(shots.sidePanel, f.trips.alt),
    ]);
  });
  it('shows the side panel (demo trips only) in the trips tile, with the agreed alts', () => {
    const tile = html.split('<article').find((a) => a.includes(esc(f.trips.t))) ?? '';
    expect(tile).toContain(`src="${SHOTS[lang].sidePanel.src}"`);
    expect(f.trips.alt).toBe(lang === 'pl' ? 'Panel boczny z listą wyjazdów w aplikacji Travelo' : 'Side panel with the trip list in the Travelo app');
    expect(f.flights.alt).toBe(lang === 'pl' ? 'Lista lotów z przesiadką w aplikacji Travelo' : 'Flight list with a layover in the Travelo app');
  });
  it('puts a row of chips under the text of the two wide tiles, reusing "evening"', () => {
    const chips = [f.flights.chips.pdf, f.flights.chips.photo, f.flights.chips.pass, f.plan.chips.morning, f.plan.chips.afternoon, dict.home.suggestions.evening];
    for (const c of chips) expect(html).toContain(`<li class="chip">${esc(c)}</li>`);
  });
  it('labels the day plan with the AI badge inside the heading', () => {
    expect(html).toContain(esc(f.plan.badge));
  });
});
