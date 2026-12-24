import { describe, expect, it } from 'vitest';
import { notFoundPage } from './notFound';

const html = notFoundPage('/assets/legal-test.css');
const count = (part: string) => html.split(part).length - 1;

describe('notFoundPage', () => {
  it('is a Polish page that is not indexed and has no canonical', () => {
    expect(html).toContain('<html lang="pl">');
    expect(html).toContain('<title>Nie ma takiej strony / Page not found — Travelo</title>');
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(html).not.toContain('rel="canonical"');
    expect(html).toContain('<link rel="stylesheet" href="/assets/legal-test.css">');
  });
  it('has one h1 and the Polish text with a link home', () => {
    expect(count('<h1')).toBe(1);
    expect(html).toMatch(/<h1[^>]*>Nie ma takiej strony<\/h1>/);
    expect(html).toContain('Adres jest błędny albo strona została przeniesiona.');
    expect(html).toMatch(/<a href="\/"[^>]*>Przejdź na stronę główną<\/a>/);
  });
  it('has the English text in a second section marked lang="en", with a link to /en/', () => {
    expect(count('<section')).toBe(2);
    expect(html).toMatch(/<section[^>]*\slang="en"/);
    expect(html).toMatch(/<h2[^>]*>Page not found<\/h2>/);
    expect(html).toContain('The address is wrong or the page has moved.');
    expect(html).toMatch(/<a href="\/en\/"[^>]*>Go to the home page<\/a>/);
    expect(html).toContain('<main class="legal-main">');
  });
  it('links the logo to the home page and uses only root-absolute addresses', () => {
    expect(html).toMatch(/<a class="legal-logo" href="\/">/);
    const urls = [...html.matchAll(/\s(?:href|src)="([^"]*)"/g)].map((m) => m[1]!);
    expect(urls.length).toBeGreaterThan(3);
    for (const u of urls) expect(u.startsWith('/'), u).toBe(true);
  });
  it('is CSP-safe: no script, inline style or handlers', () => {
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/\sstyle=/i);
    expect(html).not.toMatch(/\son[a-z]+=/i);
  });
});
