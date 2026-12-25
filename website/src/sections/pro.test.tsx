import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PRICES, formatPrice } from '../config';
import { dicts } from '../i18n';
import type { Lang } from '../i18n';
import { Pro } from './Pro';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
const count = (html: string, part: string) => html.split(part).length - 1;

describe.each(['pl', 'en'] as Lang[])('Pro (%s)', (lang) => {
  const dict = dicts[lang];
  const html = renderToStaticMarkup(<Pro lang={lang} dict={dict} />);

  it('lists all four PRO points from the dictionary', () => {
    for (const key of ['pro1', 'pro2', 'pro3', 'pro4'] as const) expect(html).toContain(esc(dict.pro[key]));
  });
  it('shows the trip, monthly and yearly price through the shared formatter', () => {
    const { currency, trip, monthly, yearly } = PRICES[lang];
    expect(html).toContain(esc(formatPrice(trip, currency, lang)));
    expect(html).toContain(esc(formatPrice(monthly, currency, lang)));
    expect(html).toContain(esc(formatPrice(yearly, currency, lang)));
  });
  it('highlights exactly one of exactly three plans', () => {
    expect(count(html, 'tier--best')).toBe(1);
    expect(count(html, 'class="card tier')).toBe(3);
  });
  it('shows the one-trip card first with its name, unit and note', () => {
    for (const key of ['trip', 'perTrip', 'tripNote'] as const) expect(html).toContain(esc(dict.pro[key]));
    const first = html.split('class="card tier')[1];
    expect(first).toContain(esc(dict.pro.trip));
  });
  it('is a left-aligned section of the new design with its own heading', () => {
    expect(html).toContain('id="pro"');
    expect(html).toContain('class="sec-head"');
    expect(count(html, '<h2')).toBe(1);
  });
});
