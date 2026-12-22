import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { dicts } from '../i18n';
import type { Lang } from '../i18n/pickLang';
import { Faq } from './Faq';

const count = (html: string, part: string) => html.split(part).length - 1;

describe.each(['pl', 'en'] as Lang[])('Faq (%s)', (lang) => {
  const html = renderToStaticMarkup(<Faq lang={lang} dict={dicts[lang]} />);

  it('is one native exclusive accordion of six questions', () => {
    expect(count(html, '<details')).toBe(6);
    expect(html.match(/<details[^>]*\sname="faq"/g)).toHaveLength(6);
  });
  it('is a left-aligned section of the new design', () => {
    expect(html).toContain('id="faq"');
    expect(html).toContain('class="sec-head"');
  });
});
