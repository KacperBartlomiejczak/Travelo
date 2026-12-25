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

  it('carries the privacy and terms 25 Dec 2026 versions and the ticket-import wording in both languages', () => {
    expect(pl.legal.privacy.updated).toBe('Wersja z 25 grudnia 2026 r.');
    expect(pl.legal.terms.updated).toBe('Wersja z 25 grudnia 2026 r.');
    expect(en.legal.privacy.updated).toBe('Version of 25 December 2026');
    expect(en.legal.terms.updated).toBe('Version of 25 December 2026');
    expect(id.legal.privacy.updated).toMatch(/^Versi 25 Desember 2026\./);
    expect(id.legal.terms.updated).toMatch(/^Versi 25 Desember 2026\./);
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

  describe('weather in the privacy policy (home-weather)', () => {
    const langs = [
      { lang: 'pl', dict: pl, only: /tylko położenie lotniska docelowego/, api: 'Weather API' },
      { lang: 'en', dict: en, only: /only the position of the destination airport/, api: 'Weather API' },
      { lang: 'id', dict: id, only: /hanya posisi bandara tujuan/, api: 'Weather API' },
    ] as const;
    const sec = (dict: { legal: typeof pl.legal }, n: string) => dict.legal.privacy.sections.find((s) => s.heading.startsWith(n))?.paragraphs ?? [];

    it.each(langs)('$lang: 2.6 says only the destination airport position goes to Google (Weather API), before the usage-count bullet', ({ dict, only, api }) => {
      const paragraphs = sec(dict, '2.6');
      const weather = paragraphs.findIndex((p) => only.test(p));
      expect(weather).toBeGreaterThan(-1);
      expect(paragraphs[weather]).toContain(api);
      expect(paragraphs[weather]).toContain('Google');
      expect(paragraphs[weather + 1]).toMatch(/pogody|the weather|cuaca/);
    });

    it.each(langs)('$lang: section 4 names the Weather API and the airport position', ({ dict, api }) => {
      const google = sec(dict, '4.').find((p) => p.startsWith('• Google'));
      expect(google).toContain(`${api}`);
      expect(google).toMatch(/lotniska docelowego|destination airport|bandara tujuan/);
    });

    it.each(langs)('$lang: section 6 keeps the weather use counts as long as the AI ones', ({ dict }) => {
      expect(sec(dict, '6.')).toContain(
        dict === pl
          ? '• Liczniki użyć funkcji AI i pogody — do usunięcia konta.'
          : dict === id
            ? '• Hitungan penggunaan fitur AI dan cuaca — sampai Anda menghapus akun.'
            : '• AI feature and weather use counts — until you delete your account.',
      );
    });

    it.each(langs)('$lang: section 3 lists weather and its request limit', ({ dict }) => {
      const rows = sec(dict, '3.').join('\n');
      expect(rows).toMatch(/propozycje zmian w planie, pogoda|suggested changes to the plan, weather|cuaca/);
      expect(rows).toMatch(/limit zapytań AI i pogody|AI and weather request limits|cuaca/);
    });
  });

  describe('specific town search in the privacy policy (plan-towns P8)', () => {
    const langs = [
      { lang: 'pl', dict: pl, town: /konkretnej miejscowości/, plan: '• Gdy tworzysz plan podróży', saved: /Wpisanego tekstu nie zapisujemy/, search: /szukaniu miejscowości/ },
      { lang: 'en', dict: en, town: /specific town/, plan: '• When you create a trip plan', saved: /We do not save the text you typed/, search: /town search/ },
      { lang: 'id', dict: id, town: /kota tertentu/, plan: '• Saat Anda membuat rencana perjalanan', saved: /Teks yang Anda ketik tidak kami simpan/, search: /saat mencari kota/ },
    ] as const;
    const sec = (dict: { legal: typeof pl.legal }, n: string) => dict.legal.privacy.sections.find((s) => s.heading.startsWith(n))?.paragraphs ?? [];
    const markdown = (lang: string) => readFileSync(join(__dirname, `../../../docs/legal/privacy-policy.${lang}.md`), 'utf8').replace(/\*\*/g, '');

    it.each(langs)('$lang: 2.6 has the town bullet right after the trip plan bullet', ({ dict, town, plan }) => {
      const paragraphs = sec(dict, '2.6');
      const at = paragraphs.findIndex((p) => town.test(p));
      expect(at).toBeGreaterThan(0);
      expect(paragraphs[at - 1]!.startsWith(plan)).toBe(true);
      expect(paragraphs[at]!.startsWith('• ')).toBe(true);
    });

    it.each(langs)('$lang: the town bullet names Google Places and Google Gemini and says the typed text is not saved', ({ dict, town, saved }) => {
      const bullet = sec(dict, '2.6').find((p) => town.test(p)) ?? '';
      expect(bullet).toContain('Google Places');
      expect(bullet).toContain('Google Gemini');
      expect(bullet).toMatch(saved);
      expect(bullet).toContain('RevenueCat');
    });

    it.each(langs)('$lang: section 4 Google bullet mentions the town search', ({ dict, search }) => {
      const google = sec(dict, '4.').find((p) => p.startsWith('• Google'));
      expect(google).toMatch(search);
    });

    it.each(langs)('$lang: the town bullet and the Google bullet match the markdown source', ({ lang, dict, town }) => {
      const md = markdown(lang);
      const bullet = sec(dict, '2.6').find((p) => town.test(p)) ?? '';
      expect(bullet).not.toBe('');
      expect(md).toContain(bullet.replace(/^• /, ''));
      const google = sec(dict, '4.').find((p) => p.startsWith('• Google')) ?? '';
      expect(md).toContain(google.replace(/^• /, ''));
    });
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
      expect(s210?.paragraphs).toHaveLength(5);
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

  describe('PRO for one trip (trip-pro)', () => {
    const langs = [
      { lang: 'pl', dict: pl, trip: /na jedną podróż/ },
      { lang: 'en', dict: en, trip: /for one trip/ },
      { lang: 'id', dict: id, trip: /untuk satu perjalanan/ },
    ] as const;
    const md = (lang: string, file: string) => readFileSync(join(__dirname, `../../../docs/legal/${file}.${lang}.md`), 'utf8').replace(/\*\*/g, '');
    const find = (sections: { heading: string; paragraphs: string[] }[], n: string) => sections.find((s) => s.heading.startsWith(n))?.paragraphs ?? [];

    it.each(langs)('$lang: terms section 7 has 8 points; 1.4, 7 and 9.2 match the markdown source', ({ lang, dict }) => {
      const sections = dict.legal.terms.sections;
      expect(find(sections, '7.')).toHaveLength(8);
      const source = md(lang, 'terms');
      for (const p of [find(sections, '1.')[3], find(sections, '9.')[1], ...find(sections, '7.')]) expect(source).toContain(p);
      expect(source).toContain(sections.find((s) => s.heading.startsWith('7.'))?.heading ?? '');
    });

    it.each(langs)('$lang: 2.10 has the one-trip paragraph and section 6 the one-trip record bullet, both matching the markdown source', ({ lang, dict, trip }) => {
      const sections = dict.legal.privacy.sections;
      const source = md(lang, 'privacy-policy');
      const paragraph = find(sections, '2.10').find((p) => trip.test(p) && p.startsWith('• ') && /transaksi|transakcji|transaction/.test(p));
      const bullet = find(sections, '6.').find((p) => trip.test(p) && p.startsWith('• '));
      expect(paragraph).toBeDefined();
      expect(bullet).toBeDefined();
      expect(source).toContain(paragraph!.replace(/^• /, ''));
      expect(source).toContain(bullet!.replace(/^• /, ''));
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
