import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { dicts, type Lang } from '../i18n';
import { Footer } from './Footer';

describe.each(['pl', 'en'] as Lang[])('Footer (%s)', (lang) => {
  const html = renderToStaticMarkup(<Footer lang={lang} dict={dicts[lang]} />);
  const anchors = html.match(/<a [^>]*>/g) ?? [];
  const find = (href: string) => anchors.find((a) => a.includes(`href="${href}"`)) ?? '';

  it('switches language with links, not buttons', () => {
    expect(html).not.toContain('<button');
    expect(find('/')).toContain('lang="pl"');
    expect(find('/en/')).toContain('lang="en"');
    expect(find('/')).toContain('hrefLang="pl"');
    expect(find('/en/')).toContain('hrefLang="en"');
  });
  it('marks only the current language with aria-current', () => {
    expect(find(lang === 'pl' ? '/' : '/en/')).toContain('aria-current="page"');
    expect(find(lang === 'pl' ? '/en/' : '/')).not.toContain('aria-current');
  });
});
