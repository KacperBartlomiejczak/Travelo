import type { PlanSlot, StoredPlanDay, StoredPlanItem } from '../../schemas/trip-plan.ts';
import { mergeReplannedDay } from '../replan-merge';

const item = (placeId: string, slot: PlanSlot): StoredPlanItem => ({ placeId, slot, reason: '', forPeople: ['owner'] });
const day = (date: string, items: StoredPlanItem[]): StoredPlanDay => ({ date, cityIata: 'LIS', items });

const d1 = day('2026-05-01', [item('m1', 'morning'), item('a1', 'afternoon'), item('m2', 'morning'), item('e1', 'evening')]);
const d2 = day('2026-05-02', [item('x', 'morning')]);
const days = [d1, d2];
const ids = (d: StoredPlanDay | undefined) => d?.items.map((i) => i.placeId);

describe('mergeReplannedDay', () => {
  it('keeps earlier slots and replaces from fromSlot, ordered by slot', () => {
    const out = mergeReplannedDay(days, '2026-05-01', 'afternoon', [item('n-e', 'evening'), item('n-a', 'afternoon')]);
    expect(ids(out[0])).toEqual(['m1', 'm2', 'n-a', 'n-e']);
  });

  it('fromSlot evening keeps morning and afternoon', () => {
    const out = mergeReplannedDay(days, '2026-05-01', 'evening', [item('n-e', 'evening')]);
    expect(ids(out[0])).toEqual(['m1', 'm2', 'a1', 'n-e']);
  });

  it('fromSlot morning replaces the whole day', () => {
    const out = mergeReplannedDay(days, '2026-05-01', 'morning', [item('n-m', 'morning')]);
    expect(ids(out[0])).toEqual(['n-m']);
  });

  it('leaves other days untouched', () => {
    const out = mergeReplannedDay(days, '2026-05-01', 'morning', []);
    expect(out[1]).toBe(d2);
    expect(out).toHaveLength(2);
  });

  it('does not mutate inputs', () => {
    const snapshot = JSON.parse(JSON.stringify(days)) as unknown;
    const items = [item('n-a', 'afternoon')];
    mergeReplannedDay(days, '2026-05-01', 'afternoon', items);
    expect(days).toEqual(snapshot);
    expect(ids(day('', items))).toEqual(['n-a']);
  });

  it('throws on unknown date', () => {
    expect(() => mergeReplannedDay(days, '2026-06-01', 'morning', [])).toThrow();
  });
});
