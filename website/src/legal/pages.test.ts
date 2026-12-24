import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SITE_URL, legalUrl } from '../config';
import { notFoundPage } from './notFound';
import { legalPages } from './pages';
import { legalPlugin } from './plugin';

const dir = join(__dirname, '../../../docs/legal');
const files = readdirSync(dir).map((name) => ({ name, text: readFileSync(join(dir, name), 'utf8') }));
const pages = legalPages(files, '/assets/legal-test.css');
const get = (n: string) => pages.find((p) => p.fileName === n)!.html;

describe('legal plugin', () => {
  const run = (folder: string) => {
    const emitted: { fileName?: string; source?: unknown }[] = [];
    const ctx = { error: (m: string): never => { throw new Error(m); }, emitFile: (f: (typeof emitted)[number]) => (emitted.push(f), '') };
    const bundle = { 'assets/legal-x.css': { type: 'asset', names: ['legal.css'], fileName: 'assets/legal-x.css' } };
    // Cast: Rollup types the hook as a function-or-object with a plugin `this`; the test supplies a minimal context.
    const hook = legalPlugin(folder).generateBundle as unknown as (this: typeof ctx, o: object, b: object) => void;
    return { emitted, call: () => hook.call(ctx, {}, bundle) };
  };
  it('fails the build when the folder is missing or has no page', () => {
    expect(run(join(dir, 'nope')).call).toThrow(/not found/);
    expect(run(__dirname).call).toThrow(/No legal pages/);
  });
  it('emits every built page', () => {
    const r = run(dir);
    r.call();
    const expected = legalPages(files, '/assets/legal-x.css');
    expect(expected.length).toBeGreaterThan(0);
    const emitted = r.emitted.map((f) => [f.fileName, f.source]);
    expect(emitted.filter(([n]) => n === '404.html')).toEqual([['404.html', notFoundPage('/assets/legal-x.css')]]);
    expect(emitted.filter(([n]) => n !== '404.html')).toEqual(expected.map((p) => [p.fileName, p.html]));
  });
});

describe('legalPages', () => {
  it('builds each document in pl, en and id, and nothing else (README stays private)', () => {
    expect(pages.map((p) => p.fileName).sort()).toEqual(
      ['delete-account', 'privacy-policy', 'terms'].flatMap((d) => [`${d}.en.html`, `${d}.id.html`, `${d}.pl.html`]),
    );
    expect(legalPages([{ name: 'README.md', text: '# Private' }, { name: 'terms.xx.md.bak', text: '# x' }], '/a.css')).toEqual([]);
  });

  it('sets lang, title, canonical and the stylesheet', () => {
    const html = get('privacy-policy.pl.html');
    expect(html).toContain('<html lang="pl">');
    expect(html).toMatch(/<title>Polityka prywatności[^<]* — Travelo<\/title>/);
    expect(html).toContain(`<link rel="canonical" href="${SITE_URL}/privacy-policy.pl">`);
    expect(html).toContain('<link rel="stylesheet" href="/assets/legal-test.css">');
    expect(html).toContain('<meta name="viewport"');
    expect(html).toMatch(/<meta name="description" content="[^"]{20,}">/);
  });

  it('matches legalUrl', () => {
    expect(legalUrl('terms', 'en')).toBe(`${SITE_URL}/terms.en`);
    expect(get('terms.en.html')).toContain(`href="${legalUrl('terms', 'en')}"`);
  });

  it('renders the privacy policy tables and no raw Markdown', () => {
    for (const l of ['pl', 'en', 'id']) {
      const html = get(`privacy-policy.${l}.html`);
      expect(html).toContain('<table>');
      expect(html).not.toContain('table-scroll');
      expect(html).not.toContain('**');
      expect(html).not.toContain('|---');
    }
  });

  it('is CSP-safe: no script, inline style or handlers', () => {
    for (const p of pages) {
      expect(p.html).not.toMatch(/<script/i);
      expect(p.html).not.toMatch(/\sstyle=/i);
      expect(p.html).not.toMatch(/\son[a-z]+=/i);
    }
  });

  it('keeps links between documents pointing at generated pages', () => {
    const names = new Set(pages.map((p) => p.fileName));
    for (const p of pages) {
      for (const m of p.html.matchAll(/href="([^"#:/][^"#:]*\.html)"/g)) expect(names.has(m[1]!)).toBe(true);
    }
    expect(get('delete-account.en.html')).toContain('href="privacy-policy.en.html"');
  });

  it('links the other languages of the same document and marks the current one', () => {
    const html = get('terms.pl.html');
    expect(html).toContain('<a href="terms.pl.html" lang="pl" hreflang="pl" aria-current="page">PL</a>');
    expect(html).toContain('<a href="terms.en.html" lang="en" hreflang="en">EN</a>');
    expect(html).toContain('<a href="terms.id.html" lang="id" hreflang="id">ID</a>');
    expect(html).toContain('href="/"');
  });

  it('lists every built page in the sitemap, without .html', () => {
    const sitemap = readFileSync(join(__dirname, '../../public/sitemap.xml'), 'utf8');
    for (const p of pages) expect(sitemap).toContain(`<loc>${SITE_URL}/${p.fileName.replace(/\.html$/, '')}</loc>`);
  });

  it('gives every page a canonical without .html', () => {
    for (const p of pages) expect(p.html).toContain(`<link rel="canonical" href="${SITE_URL}/${p.fileName.replace(/\.html$/, '')}">`);
  });

  it('escapes the title', () => {
    const [p] = legalPages([{ name: 'terms.id.md', text: '# A "b" <i> & c\n\nText that is long enough for a description of the page.' }], '/a.css');
    expect(p!.html).toContain('<title>A &quot;b&quot; &lt;i&gt; &amp; c — Travelo</title>');
  });
});
