import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dicts, type Lang } from './i18n';
import { buildPage, render } from './prerender';

const template =
  '<!doctype html><html lang="pl"><head><!--head--></head><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>';
const escape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
const count = (html: string, part: string) => html.split(part).length - 1;

afterEach(() => vi.unstubAllGlobals());

describe.each(['pl', 'en'] as Lang[])('buildPage (%s)', (lang) => {
  const page = buildPage(template, lang);
  it('has exactly one h1 and every FAQ question', () => {
    expect(count(page, '<h1')).toBe(1);
    const faq = dicts[lang].faq;
    for (const key of ['q1', 'q2', 'q3', 'q4', 'q5', 'q6'] as const) expect(page).toContain(escape(faq[key].q));
  });
  it('contains the why section title in the static html', () => {
    expect(page).toContain(escape(dicts[lang].why.title));
  });
  it('fills the head once and leaves no marker', () => {
    expect(page).not.toContain('<!--head-->');
    expect(count(page, '<title>')).toBe(1);
    expect(count(page, '<meta name="description"')).toBe(1);
    expect(count(page, '<link rel="canonical"')).toBe(1);
    expect(page).toContain(`<title>${escape(dicts[lang].meta.title)}</title>`);
  });
  it('sets html lang, fills the root and keeps the script tag', () => {
    expect(page).toContain(`<html lang="${lang}">`);
    expect(page).not.toContain('<div id="root"></div>');
    expect(page).toMatch(/<div id="root"><[^]+<\/div>/);
    expect(page).toContain('<script type="module" src="/src/main.tsx"></script>');
  });
});

describe('buildPage markers', () => {
  it('throws when the root marker is missing', () => {
    expect(() => buildPage(template.replace('<div id="root"></div>', ''), 'pl')).toThrow(/root/);
  });
  it('throws when the html lang marker is missing', () => {
    expect(() => buildPage(template.replace('<html lang="pl">', '<html>'), 'pl')).toThrow(/lang/);
  });
  it('throws when the head marker is missing', () => {
    expect(() => buildPage(template.replace('<!--head-->', ''), 'pl')).toThrow(/head/);
  });
  it('does not interpret $ patterns in the rendered page', () => {
    expect(buildPage(template, 'en')).toContain('$7.99');
  });
});

describe('real index.html', () => {
  const html = readFileSync(join(__dirname, '../index.html'), 'utf8');
  it('contains both markers exactly once', () => {
    expect(count(html, '<div id="root"></div>')).toBe(1);
    expect(count(html, '<html lang=')).toBe(1);
  });
  it('has the head marker once and no language-specific head tags of its own', () => {
    expect(count(html, '<!--head-->')).toBe(1);
    expect(html).not.toContain('<title');
    expect(html).not.toContain('rel="canonical"');
    expect(html).not.toContain('og:title');
  });
  it('can be built for both languages', () => {
    expect(() => buildPage(html, 'pl')).not.toThrow();
    expect(buildPage(html, 'en')).toContain('<html lang="en"');
  });
});

describe('render', () => {
  it('does not depend on navigator.share (first client render equals the server render)', () => {
    vi.stubGlobal('navigator', {});
    const without = render('pl');
    vi.stubGlobal('navigator', { share: () => Promise.resolve() });
    expect(render('pl')).toBe(without);
  });
});
