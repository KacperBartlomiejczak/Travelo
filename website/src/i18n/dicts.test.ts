import { describe, expect, it } from 'vitest';
import { dicts } from './index';

const walk = (o: unknown, p = ''): [string, unknown][] =>
  typeof o === 'object' && o !== null
    ? Object.entries(o).flatMap(([k, v]) => walk(v, p ? `${p}.${k}` : k))
    : [[p, o]];

describe('dicts', () => {
  const pl = walk(dicts.pl);
  const en = walk(dicts.en);
  it('have identical keys', () => {
    expect(en.map(([k]) => k).sort()).toEqual(pl.map(([k]) => k).sort());
  });
  it('have non-empty string leaves', () => {
    for (const [k, v] of [...pl, ...en]) {
      expect(typeof v === 'string' && v.trim() !== '' && v === v.trim(), k).toBe(true);
    }
  });
  it('cover the new home copy, with the corrected claims', () => {
    const keys = pl.map(([k]) => k);
    expect(keys).toContain('home.cta.see');
    expect(keys).toContain('home.cta.get');
    expect(keys.filter((k) => k.startsWith('home.friends.tags.'))).toHaveLength(17);
    expect(keys.filter((k) => k.startsWith('home.suggestions.reasons.'))).toHaveLength(8);
    const text = [...pl, ...en].map(([k, v]) => [k, String(v)] as const);
    for (const [k, v] of text.filter(([k]) => k.startsWith('home.'))) {
      expect(v, k).not.toMatch(/—|<\s*10|read-only|tylko do odczytu|street mode|48/i);
    }
    expect(dicts.pl.home.cta).toEqual({ see: 'Zobacz, jak to działa', get: 'Pobierz aplikację' });
    expect(dicts.en.home.cta).toEqual({ see: 'See how it works', get: 'Get the app' });
  });
});
