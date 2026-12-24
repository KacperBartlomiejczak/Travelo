import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { dicts, type Lang } from '../i18n';
import { Why } from './Why';

const count = (html: string, part: string) => html.split(part).length - 1;
const text = (html: string, tag: string) => [...html.matchAll(new RegExp(`<${tag}[^>]*>(.*?)</${tag}>`, 'g'))].map((m) => m[1]);
const escape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');

describe.each(['pl', 'en'] as Lang[])('Why (%s)', (lang) => {
  const w = dicts[lang].why;
  const html = renderToStaticMarkup(<Why dict={dicts[lang]} />);

  it('is a labelled section whose id points at its only h2', () => {
    expect(html).toContain('id="why"');
    expect(count(html, '<h2')).toBe(1);
    const labelled = html.match(/aria-labelledby="([^"]+)"/)?.[1];
    expect(labelled).toBeTruthy();
    expect(html).toMatch(new RegExp(`<h2[^>]*id="${labelled}"`));
    expect(text(html, 'h2')).toEqual([escape(w.title)]);
  });
  it('shows the lead', () => {
    expect(html).toContain(escape(w.lead));
  });
  it('has three h3 points in order, each with its text', () => {
    expect(text(html, 'h3')).toEqual([w.one.t, w.group.t, w.together.t].map(escape));
    for (const d of [w.one.d, w.group.d, w.together.d]) expect(html).toContain(escape(d));
  });
  it('is a list of three items', () => {
    expect(count(html, '<ul')).toBe(1);
    expect(count(html, '<li')).toBe(3);
  });
});
