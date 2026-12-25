import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { dicts } from '../i18n';
import type { Lang } from '../i18n';
import { Faq } from './Faq';

const count = (html: string, part: string) => html.split(part).length - 1;

describe.each(['pl', 'en'] as Lang[])('Faq (%s)', (lang) => {
  const html = renderToStaticMarkup(<Faq lang={lang} dict={dicts[lang]} />);

  it('is one native exclusive accordion of six questions', () => {
    expect(count(html, '<details')).toBe(6);
    expect(html.match(/<details[^>]*\sname="faq"/g)).toHaveLength(6);
  });
  it('mentions the one-trip purchase in the PRO answer', () => {
    const a = dicts[lang].faq.q4.a;
    expect(a).toMatch(lang === 'pl' ? /jedną podróż/ : /one trip/);
    expect(html).toContain(a.replace(/"/g, '&quot;'));
  });
  it('is a left-aligned section of the new design', () => {
    expect(html).toContain('id="faq"');
    expect(html).toContain('class="sec-head"');
  });
});
