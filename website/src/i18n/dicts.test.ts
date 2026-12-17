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
});
