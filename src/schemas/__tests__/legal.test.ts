import { readFileSync } from 'fs';
import { join } from 'path';
import { LegalDocSchema, LegalDocumentSchema } from '../legal';
import en from '@/i18n/locales/en.json';
import id from '@/i18n/locales/id.json';
import pl from '@/i18n/locales/pl.json';

function keyPaths(value: unknown, prefix = ''): string[] {
  if (Array.isArray(value)) return [prefix, ...value.flatMap((item, i) => keyPaths(item, `${prefix}[${i}]`))];
  if (typeof value === 'object' && value !== null) return Object.entries(value).flatMap(([k, v]) => keyPaths(v, prefix ? `${prefix}.${k}` : k));
  return [prefix];
}

describe('legal schemas', () => {
  it('accepts privacy and terms only', () => {
    expect(LegalDocSchema.safeParse('privacy').success).toBe(true);
    expect(LegalDocSchema.safeParse('terms').success).toBe(true);
    expect(LegalDocSchema.safeParse('foo').success).toBe(false);
  });

  it('rejects a document without sections', () => {
    expect(LegalDocumentSchema.safeParse({ title: 'x', updated: 'y', sections: [] }).success).toBe(false);
    expect(LegalDocumentSchema.safeParse({ title: 'x' }).success).toBe(false);
  });

  it.each(['privacy', 'terms'] as const)('%s parses in both languages with the same number of sections', (doc) => {
    const parsedPl = LegalDocumentSchema.parse(pl.legal[doc]);
    const parsedEn = LegalDocumentSchema.parse(en.legal[doc]);
    const parsedId = LegalDocumentSchema.parse(id.legal[doc]);
    expect(parsedId.sections).toHaveLength(parsedEn.sections.length);
    parsedId.sections.forEach((s, i) => expect(s.paragraphs).toHaveLength(parsedEn.sections[i].paragraphs.length));
    expect(parsedPl.sections).toHaveLength(parsedEn.sections.length);
    parsedPl.sections.forEach((s, i) => expect(s.paragraphs).toHaveLength(parsedEn.sections[i].paragraphs.length));
  });

  it('every legal key path exists in both dictionaries', () => {
    expect(keyPaths(pl.legal)).toEqual(keyPaths(en.legal));
    expect(keyPaths(id.legal)).toEqual(keyPaths(en.legal));
  });

  it('carries the privacy 23 Dec and terms 21 Dec 2026 versions and the ticket-import wording in both languages', () => {
    expect(pl.legal.privacy.updated).toBe('Wersja z 23 grudnia 2026 r.');
    expect(pl.legal.terms.updated).toBe('Wersja z 21 grudnia 2026 r.');
    expect(en.legal.privacy.updated).toBe('Version of 23 December 2026');
    expect(en.legal.terms.updated).toBe('Version of 21 December 2026');
    expect(id.legal.privacy.updated).toMatch(/^Versi 23 Desember 2026\./);
    expect(id.legal.terms.updated).toMatch(/^Versi 21 Desember 2026\./);
    for (const doc of ['privacy', 'terms'] as const) expect(id.legal[doc].updated).toContain('versi bahasa Polandia yang berlaku');
    expect(id.legal.privacy.sections.some((s) => s.heading.startsWith('2.8'))).toBe(true);
    expect(pl.legal.privacy.sections.some((s) => s.heading === '2.8 Import biletu lotniczego')).toBe(true);
    expect(en.legal.privacy.sections.some((s) => s.heading === '2.8 Flight ticket import')).toBe(true);
    const sec = (l: typeof pl, h: string) => l.legal.privacy.sections.find((s) => s.heading.startsWith(h))?.paragraphs ?? [];
    expect(sec(pl, '2.7').at(-1)).toMatch(/^Aplikacja nie używa.*Sentry/);
    expect(sec(en, '2.7').at(-1)).toMatch(/^The App does not use.*Sentry/);
    expect(sec(pl, '2.8').some((p) => p.startsWith('Aplikacja nie używa'))).toBe(false);
    expect(sec(en, '2.8').some((p) => p.startsWith('The App does not use'))).toBe(false);
    const terms6 = (l: typeof pl) => l.legal.terms.sections.find((s) => s.heading.startsWith('6.'))?.paragraphs ?? [];
    expect(terms6(pl).some((p) => p.startsWith('6. Import biletu'))).toBe(true);
    expect(terms6(en).some((p) => p.startsWith('6. Ticket import'))).toBe(true);
  });

  describe('Sentry disclosure in the privacy policy', () => {
    const langs = [
      { lang: 'pl', dict: pl },
      { lang: 'en', dict: en },
      { lang: 'id', dict: id },
    ] as const;

    it.each(langs)('$lang: has section 2.9 about Sentry and mentions Sentry in sections 3, 4, 5, 6', ({ dict }) => {
      const sections = dict.legal.privacy.sections;
      const s29 = sections.find((s) => s.heading.startsWith('2.9'));
      expect(s29?.heading).toContain('Sentry');
      expect(s29?.paragraphs).toHaveLength(5);
      expect(sections.findIndex((s) => s.heading.startsWith('2.9'))).toBe(sections.findIndex((s) => s.heading.startsWith('2.8')) + 1);
      for (const n of ['3.', '4.', '5.', '6.']) {
        const sec = sections.find((s) => s.heading.startsWith(n));
        expect(sec?.paragraphs.some((p) => p.includes('Sentry'))).toBe(true);
      }
    });

    it.each(langs)('$lang: 2.7 last paragraph and 2.9 paragraphs match the markdown source', ({ lang, dict }) => {
      const md = readFileSync(join(__dirname, `../../../docs/legal/privacy-policy.${lang}.md`), 'utf8').replace(/\*\*/g, '');
      const s29 = dict.legal.privacy.sections.find((s) => s.heading.startsWith('2.9'));
      expect(s29).toBeDefined();
      const last27 = dict.legal.privacy.sections.find((s) => s.heading.startsWith('2.7'))?.paragraphs.at(-1) ?? '';
      expect(md).toContain(last27);
      for (const p of s29?.paragraphs ?? []) expect(md).toContain(p.replace(/^• /, ''));
    });

    it.each(langs)('$lang: has section 2.10 about RevenueCat and mentions it in sections 3, 4, 5, 6 and 8', ({ dict }) => {
      const sections = dict.legal.privacy.sections;
      const s210 = sections.find((s) => s.heading.startsWith('2.10'));
      expect(s210?.heading).toContain('RevenueCat');
      expect(s210?.paragraphs).toHaveLength(4);
      expect(sections.findIndex((s) => s.heading.startsWith('2.10'))).toBe(sections.findIndex((s) => s.heading.startsWith('2.9')) + 1);
      for (const n of ['3.', '4.', '5.', '6.', '8.']) {
        const sec = sections.find((s) => s.heading.startsWith(n));
        expect(sec?.paragraphs.some((p) => p.includes('RevenueCat'))).toBe(true);
      }
    });

    it.each(langs)('$lang: 2.10 and the new section 8 paragraph match the markdown source', ({ lang, dict }) => {
      const md = readFileSync(join(__dirname, `../../../docs/legal/privacy-policy.${lang}.md`), 'utf8').replace(/\*\*/g, '');
      const sections = dict.legal.privacy.sections;
      const s210 = sections.find((s) => s.heading.startsWith('2.10'));
      expect(s210).toBeDefined();
      for (const p of s210?.paragraphs ?? []) expect(md).toContain(p.replace(/^• /, ''));
      const added = sections.find((s) => s.heading.startsWith('8.'))?.paragraphs.find((p) => p.includes('RevenueCat')) ?? '';
      expect(added).not.toBe('');
      expect(md).toContain(added);
    });
  });

  describe('Brevo disclosure in the privacy policy', () => {
    const langs = [
      { lang: 'pl', dict: pl },
      { lang: 'en', dict: en },
      { lang: 'id', dict: id },
    ] as const;

    it.each(langs)('$lang: section 4 has a Brevo paragraph and section 5 mentions Brevo', ({ dict }) => {
      const sections = dict.legal.privacy.sections;
      expect(sections.find((s) => s.heading.startsWith('4.'))?.paragraphs.some((p) => p.includes('Brevo'))).toBe(true);
      expect(sections.find((s) => s.heading.startsWith('5.'))?.paragraphs.some((p) => p.includes('Brevo'))).toBe(true);
    });

    it.each([
      { lang: 'pl', dict: pl, period: 'przez miesiąc od wysłania' },
      { lang: 'en', dict: en, period: 'for one month after sending' },
      { lang: 'id', dict: id, period: 'selama satu bulan setelah pengiriman' },
    ] as const)('$lang: section 6 has a Brevo paragraph with the one-month period', ({ dict, period }) => {
      const s6 = dict.legal.privacy.sections.find((s) => s.heading.startsWith('6.'));
      expect(s6?.paragraphs.some((p) => p.includes('Brevo') && p.includes(period))).toBe(true);
    });

    it.each(langs)('$lang: the Brevo texts match the markdown source', ({ lang, dict }) => {
      const md = readFileSync(join(__dirname, `../../../docs/legal/privacy-policy.${lang}.md`), 'utf8').replace(/\*\*/g, '');
      for (const n of ['4.', '5.', '6.']) {
        const paragraphs = dict.legal.privacy.sections.find((s) => s.heading.startsWith(n))?.paragraphs.filter((p) => p.includes('Brevo')) ?? [];
        expect(paragraphs.length).toBeGreaterThan(0);
        for (const p of paragraphs) expect(md).toContain(p.replace(/^• /, ''));
      }
    });
  });

  it.each(['privacy', 'terms'] as const)('id %s: every heading and paragraph appears in the markdown source', (doc) => {
    const norm = (t: string) => t.replace(/\*\*/g, '').replace(/^• /, '').replace(/\s+/g, ' ').trim();
    const file = doc === 'privacy' ? 'privacy-policy' : 'terms';
    const source = readFileSync(join(__dirname, `../../../docs/legal/${file}.id.md`), 'utf8')
      .replace(/\[([^\]]*)\]\(([^)]*)\)/g, (_, text: string, url: string) => `${text} (${url.startsWith('http') ? url : `https://gettravelo.app/${url}`})`) // links become "text (url)"
      .replace(/^\|(.*)\|\s*$/gm, (_, row: string) => row.split('|').map((c) => c.trim()).join(' — ')); // table rows
    const md = norm(source);
    const { title, updated, sections } = id.legal[doc];
    const missing = [title, updated, ...sections.flatMap((s) => [s.heading, ...s.paragraphs])].filter((t) => t && !md.includes(norm(t)));
    expect(missing).toEqual([]);
  });
});
