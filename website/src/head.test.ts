import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SITE_URL } from './config';
import { dicts, type Lang } from './i18n';
import { headTags } from './head';

const count = (html: string, part: string) => html.split(part).length - 1;
const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const URLS: Record<Lang, string> = { pl: `${SITE_URL}/`, en: `${SITE_URL}/en/` };
const TITLES: Record<Lang, string> = {
  pl: 'Travelo: planer wyjazdów ze znajomymi dla organizatora',
  en: 'Travelo: group trip planner for the organizer',
};
const LOCALES: Record<Lang, [string, string]> = { pl: ['pl_PL', 'en_US'], en: ['en_US', 'pl_PL'] };
const hreflangs = (html: string) => [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => `${m[1]} ${m[2]}`).sort();

describe.each(['pl', 'en'] as Lang[])('headTags (%s)', (lang) => {
  const html = headTags(lang);
  const meta = dicts[lang].meta;

  it('uses the S3 title and the unchanged description', () => {
    expect(meta.title).toBe(TITLES[lang]);
    expect(count(html, '<title>')).toBe(1);
    expect(html).toContain(`<title>${escape(meta.title)}</title>`);
    expect(count(html, '<meta name="description"')).toBe(1);
    expect(html).toContain(`<meta name="description" content="${escape(meta.description)}"`);
  });
  it('has one canonical and og:url, both the page address', () => {
    expect(count(html, '<link rel="canonical"')).toBe(1);
    expect(html).toContain(`<link rel="canonical" href="${URLS[lang]}"`);
    expect(count(html, '<meta property="og:url"')).toBe(1);
    expect(html).toContain(`<meta property="og:url" content="${URLS[lang]}"`);
  });
  it('has the open graph text and image tags exactly once', () => {
    for (const p of ['og:title', 'og:description', 'og:image', 'og:image:width', 'og:image:height', 'og:image:alt', 'og:locale']) {
      expect(count(html, `<meta property="${p}" `), p).toBe(1);
    }
    expect(html).toContain(`<meta property="og:title" content="${escape(meta.title)}"`);
    expect(html).toContain(`<meta property="og:description" content="${escape(meta.description)}"`);
    expect(html).toContain(`<meta property="og:image" content="${SITE_URL}/og-${lang}.jpg"`);
    expect(html).toContain('<meta property="og:image:width" content="1200"');
    expect(html).toContain('<meta property="og:image:height" content="630"');
    expect(meta.ogAlt.trim()).not.toBe('');
    expect(html).toContain(`<meta property="og:image:alt" content="${escape(meta.ogAlt)}"`);
  });
  it('sets the locale and the other one as alternate', () => {
    expect(html).toContain(`<meta property="og:locale" content="${LOCALES[lang][0]}"`);
    expect(count(html, '<meta property="og:locale:alternate"')).toBe(1);
    expect(html).toContain(`<meta property="og:locale:alternate" content="${LOCALES[lang][1]}"`);
  });
  it('has the same hreflang set in both languages, including the own canonical', () => {
    const set = hreflangs(html);
    expect(set).toEqual([`en ${SITE_URL}/en/`, `pl ${SITE_URL}/`, `x-default ${SITE_URL}/en/`].sort());
    expect(set).toEqual(hreflangs(headTags(lang === 'pl' ? 'en' : 'pl')));
    expect(set).toContain(`${lang} ${URLS[lang]}`);
  });
  it('has one JSON-LD WebSite block that parses', () => {
    expect(count(html, '<script type="application/ld+json">')).toBe(1);
    const json = html.match(/<script type="application\/ld\+json">([^]*?)<\/script>/)![1]!;
    expect(JSON.parse(json)).toMatchObject({ '@context': 'https://schema.org', '@type': 'WebSite', name: 'Travelo', url: `${SITE_URL}/` });
  });
});

describe('headTags escaping', () => {
  const original = dicts.pl.meta.title;
  afterEach(() => {
    dicts.pl.meta.title = original;
  });
  it('escapes ", < and & in texts', () => {
    dicts.pl.meta.title = 'A "b" <i> & c';
    const html = headTags('pl');
    expect(html).toContain('<title>A &quot;b&quot; &lt;i&gt; &amp; c</title>');
    expect(html).toContain('content="A &quot;b&quot; &lt;i&gt; &amp; c"');
    expect(html).not.toContain('<i>');
  });
});

describe.each(['pl', 'en'] as Lang[])('og image (%s)', (lang) => {
  const file = join(__dirname, `../public/og-${lang}.jpg`);
  const size = (buf: Buffer) => {
    expect(buf.readUInt16BE(0)).toBe(0xffd8);
    let i = 2;
    while (i < buf.length) {
      const marker = buf.readUInt16BE(i);
      // SOF0..SOF15 except DHT (C4), JPG (C8) and DAC (CC) carry the size
      if (marker >= 0xffc0 && marker <= 0xffcf && ![0xffc4, 0xffc8, 0xffcc].includes(marker)) {
        return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      }
      i += 2 + buf.readUInt16BE(i + 2);
    }
    throw new Error('no SOF marker');
  };
  it('exists, is 1200x630 and under 300 KB', () => {
    expect(size(readFileSync(file))).toEqual({ width: 1200, height: 630 });
    expect(statSync(file).size).toBeLessThan(300 * 1024);
  });
});

describe('sitemap', () => {
  const xml = readFileSync(join(__dirname, '../public/sitemap.xml'), 'utf8');
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).sort();
  it('lists exactly the two home pages and every legal page, none with .html', () => {
    const legal = ['delete-account', 'privacy-policy', 'terms'].flatMap((d) => ['en', 'id', 'pl'].map((l) => `${SITE_URL}/${d}.${l}`));
    expect(locs).toEqual([`${SITE_URL}/`, `${SITE_URL}/en/`, ...legal].sort());
    for (const l of locs) expect(l).not.toMatch(/\.html$/);
  });
});
