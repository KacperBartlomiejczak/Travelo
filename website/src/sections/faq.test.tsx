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
  it('lists the town choice among the four PRO features', () => {
    expect(html).toContain(lang === 'pl' ? 'cztery rzeczy: wybór konkretnych miejscowości w planie' : 'four things: choosing specific towns in the plan');
  });
  it('is a left-aligned section of the new design', () => {
    expect(html).toContain('id="faq"');
    expect(html).toContain('class="sec-head"');
  });
});
