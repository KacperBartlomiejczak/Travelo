import { describe, expect, it } from 'vitest';
import { dicts } from '../i18n';
import { INITIAL, REASON_IDS, mapsUrl, reduce, type Event, type State } from './rebuild';

const run = (events: Event[], from: State = INITIAL) => events.reduce(reduce, from);
const none: State = { ...INITIAL, reasons: { rain: false, heat: false, closed: false, tired: false } };

describe('rebuild reasons', () => {
  it('match the dictionary', () => {
    for (const lang of ['pl', 'en'] as const) {
      expect([...REASON_IDS].sort()).toEqual(Object.keys(dicts[lang].home.suggestions.reasons).sort());
    }
  });
});

describe('rebuild reducer', () => {
  it('starts in the form', () => {
    expect(INITIAL.step).toBe('form');
  });
  it('does nothing when asking without a reason', () => {
    expect(reduce(none, { type: 'ask' })).toBe(none);
  });
  it('goes form, thinking, preview, done', () => {
    const t = run([{ type: 'ask' }]);
    expect(t.step).toBe('thinking');
    expect(run([{ type: 'ask' }, { type: 'thought' }]).step).toBe('preview');
    expect(run([{ type: 'ask' }, { type: 'thought' }, { type: 'replace' }]).step).toBe('done');
  });
  it('keep returns to the old evening', () => {
    expect(run([{ type: 'ask' }, { type: 'thought' }, { type: 'keep' }]).step).toBe('form');
  });
  it('shows the reason that was asked for', () => {
    const s = run([{ type: 'toggle', reason: 'rain' }, { type: 'toggle', reason: 'tired' }, { type: 'ask' }]);
    expect(s.asked).toBe('tired');
    expect(run([{ type: 'ask' }]).asked).toBe('rain');
  });
  it('changing a reason goes back to the form', () => {
    const preview = run([{ type: 'ask' }, { type: 'thought' }]);
    const s = reduce(preview, { type: 'toggle', reason: 'heat' });
    expect(s.step).toBe('form');
    expect(s.reasons.heat).toBe(true);
    expect(s.asked).toBeNull();
    expect(reduce(run([{ type: 'ask' }, { type: 'thought' }, { type: 'replace' }]), { type: 'toggle', reason: 'heat' }).step).toBe('form');
  });
  it('ignores a reason change while thinking', () => {
    const t = run([{ type: 'ask' }]);
    expect(reduce(t, { type: 'toggle', reason: 'heat' })).toBe(t);
  });
  it('reset returns to the start from any step', () => {
    expect(run([{ type: 'ask' }, { type: 'thought' }, { type: 'replace' }, { type: 'reset' }])).toEqual(INITIAL);
    expect(run([{ type: 'toggle', reason: 'heat' }, { type: 'ask' }, { type: 'reset' }])).toEqual(INITIAL);
  });
  it('ignores events that arrive in the wrong state', () => {
    expect(run([{ type: 'ask' }, { type: 'reset' }, { type: 'thought' }])).toEqual(INITIAL);
    expect(reduce(INITIAL, { type: 'replace' })).toBe(INITIAL);
    expect(reduce(INITIAL, { type: 'keep' })).toBe(INITIAL);
    const t = run([{ type: 'ask' }]);
    expect(reduce(t, { type: 'ask' })).toBe(t);
    expect(reduce(t, { type: 'replace' })).toBe(t);
    const d = run([{ type: 'ask' }, { type: 'thought' }, { type: 'replace' }]);
    expect(reduce(d, { type: 'thought' })).toBe(d);
    expect(reduce(d, { type: 'ask' })).toBe(d);
  });
});

describe('mapsUrl', () => {
  it('uses the documented search form and encodes the query', () => {
    expect(mapsUrl('Goldenes Dachl Innsbruck')).toBe('https://www.google.com/maps/search/?api=1&query=Goldenes%20Dachl%20Innsbruck');
    expect(mapsUrl('A&B')).toContain('query=A%26B');
  });
});
