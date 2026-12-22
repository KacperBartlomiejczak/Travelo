import { describe, expect, it } from 'vitest';
import { dicts } from '../i18n';
import {
  GROUP_IDS,
  GROUPS,
  TAG_IDS,
  TRAVELLERS,
  cleanCode,
  cleanName,
  initialOf,
  shownName,
  summarize,
  toggleTag,
} from './friends';

describe('friends demo data', () => {
  it('has the six groups and 17 tags of the dictionary', () => {
    for (const lang of ['pl', 'en'] as const) {
      const f = dicts[lang].home.friends;
      expect([...GROUP_IDS].sort()).toEqual(Object.keys(f.groups).sort());
      expect([...TAG_IDS].sort()).toEqual(Object.keys(f.tags).sort());
    }
    expect(TAG_IDS).toHaveLength(17);
    expect(new Set(TAG_IDS).size).toBe(17);
  });
  it('seats 5 travellers: 4 fixed ones plus the new friend', () => {
    expect(TRAVELLERS).toHaveLength(4);
    expect(TRAVELLERS.filter((t) => t.you)).toHaveLength(1);
  });
});

describe('inputs', () => {
  it('falls back to the default name for empty or blank input', () => {
    expect(shownName('', 'Friend 4')).toBe('Friend 4');
    expect(shownName('   ', 'Friend 4')).toBe('Friend 4');
    expect(shownName(' Ola ', 'Friend 4')).toBe('Ola');
  });
  it('cuts the name to 24 characters', () => {
    expect(cleanName('x'.repeat(40))).toHaveLength(24);
    expect(cleanName('Ola')).toBe('Ola');
  });
  it('uppercases the code and cuts it to 6 characters', () => {
    expect(cleanCode('ab3d9fgh')).toBe('AB3D9F');
    expect(cleanCode('k7m')).toBe('K7M');
  });
  it('takes the first letter as the avatar initial', () => {
    expect(initialOf('ola')).toBe('O');
    expect(initialOf('żaneta')).toBe('Ż');
  });
});

describe('summarize', () => {
  it('counts the fixed travellers from data when nothing is picked', () => {
    const s = summarize([]);
    for (const g of GROUP_IDS) {
      expect(s.counts[g]).toBe(TRAVELLERS.filter((t) => t.groups.includes(g)).length);
      expect(s.has[g]).toBe(false);
    }
  });
  it('toggling a tag changes the friend groups and the order of the bar', () => {
    const before = summarize([]);
    const target = GROUP_IDS.find((g) => g !== before.top && before.counts[g] === before.counts[before.top] - 1);
    if (!target) throw new Error('demo data changed: no group one person behind the top one');
    const tag = GROUPS[target][0];
    const picked = toggleTag([], tag);
    const after = summarize(picked);
    expect(after.has[target]).toBe(true);
    expect(after.counts[target]).toBe(before.counts[target] + 1);
    expect(after.ranked.indexOf(target)).toBeLessThan(before.ranked.indexOf(target));
    expect(toggleTag(picked, tag)).toEqual([]);
  });
  it('ranks most shared first and keeps the group order on ties', () => {
    const s = summarize([]);
    const sorted = [...s.ranked].sort((a, b) => s.counts[b] - s.counts[a] || GROUP_IDS.indexOf(a) - GROUP_IDS.indexOf(b));
    expect(s.ranked).toEqual(sorted);
    const picked = GROUP_IDS.map((g) => GROUPS[g][0]);
    const all = summarize(picked);
    const sortedAll = [...all.ranked].sort((a, b) => all.counts[b] - all.counts[a] || GROUP_IDS.indexOf(a) - GROUP_IDS.indexOf(b));
    expect(all.ranked).toEqual(sortedAll);
  });
  it('lists only groups somebody likes', () => {
    const s = summarize([]);
    expect(s.ranked.every((g) => s.counts[g] > 0)).toBe(true);
  });
  it('a second pick in the same group does not count twice', () => {
    const [a, b] = GROUPS.nature;
    expect(summarize([a, b]).counts.nature).toBe(summarize([a]).counts.nature);
  });
});
