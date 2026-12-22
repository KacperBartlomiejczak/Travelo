import { isTargetUnchanged, keptItems, mergeChange, planPlaceIds, scopeItems, turnedDownPlaceIds } from '@/lib/adjust-scope';
import type { PlanChangeRequest, PlanSlot, StoredPlanDay } from '@/schemas';

const item = (placeId: string, slot: PlanSlot = 'morning') => ({ placeId, slot, reason: '', forPeople: ['owner'] });
const DATE = '2026-12-01';
const DAYS: StoredPlanDay[] = [
  {
    date: DATE,
    cityIata: 'LIS',
    items: [item('a'), item('b', 'afternoon'), item('c', 'afternoon'), item('d', 'evening')],
    layovers: [{ airportIata: 'LIS', start: '2026-12-01T08:00:00Z', end: '2026-12-01T16:00:00Z', direction: 'outbound', items: [item('lay')] }],
  },
  { date: '2026-12-02', cityIata: 'LIS', items: [item('e')] },
];
const places = (items: { placeId: string }[]) => items.map((i) => i.placeId);
// A partial request: only the fields the scope functions read.
const request = (over: Partial<PlanChangeRequest> = {}) =>
  ({
    target: { kind: 'slot', date: DATE, slot: 'afternoon' },
    replacement: [item('n', 'afternoon')],
    replacedPlaceIds: ['b', 'c'],
    status: 'pending',
    ...over,
  }) as PlanChangeRequest & { target: { kind: 'slot'; date: string; slot: PlanSlot } };

it('scopeItems: a place, a part of the day, the day; never layovers; nothing for an unknown day', () => {
  expect(places(scopeItems(DAYS, { kind: 'item', date: DATE, slot: 'afternoon', placeId: 'c' }))).toEqual(['c']);
  expect(places(scopeItems(DAYS, { kind: 'item', date: DATE, slot: 'morning', placeId: 'c' }))).toEqual([]);
  expect(places(scopeItems(DAYS, { kind: 'slot', date: DATE, slot: 'afternoon' }))).toEqual(['b', 'c']);
  expect(places(scopeItems(DAYS, { kind: 'day', date: DATE }))).toEqual(['a', 'b', 'c', 'd']);
  expect(scopeItems(DAYS, { kind: 'day', date: '2027-01-01' })).toEqual([]);
});

it('planPlaceIds includes layovers', () => {
  expect(planPlaceIds(DAYS)).toEqual(['a', 'b', 'c', 'd', 'lay', 'e']);
});

it('isTargetUnchanged: same places in the scope and no new one elsewhere in the plan', () => {
  expect(isTargetUnchanged(DAYS, request())).toBe(true);
  expect(isTargetUnchanged(DAYS, request({ replacedPlaceIds: ['b'] }))).toBe(false);
  expect(isTargetUnchanged(DAYS, request({ replacedPlaceIds: ['b', 'x'] }))).toBe(false);
  expect(isTargetUnchanged(DAYS, request({ replacement: [item('lay', 'afternoon')] }))).toBe(false);
  expect(isTargetUnchanged(DAYS, request({ replacement: [item('c', 'afternoon')] }))).toBe(true);
});

it('mergeChange replaces only the scope, in slot order; other days stay the same objects', () => {
  const merged = mergeChange(DAYS, { kind: 'slot', date: DATE, slot: 'afternoon' }, [item('n', 'afternoon')]);
  expect(places(merged[0]!.items)).toEqual(['a', 'n', 'd']);
  expect(merged[0]!.layovers).toBe(DAYS[0]!.layovers);
  expect(merged[1]).toBe(DAYS[1]);
});

it('turnedDownPlaceIds: replaced places of accepted changes, new places of rejected ones, nothing for the rest', () => {
  expect(turnedDownPlaceIds([request({ status: 'accepted' })])).toEqual(['b', 'c']);
  expect(turnedDownPlaceIds([request({ status: 'accepted', replacement: [item('b', 'afternoon')] })])).toEqual(['c']);
  expect(turnedDownPlaceIds([request({ status: 'rejected' })])).toEqual(['n']);
  for (const status of ['pending', 'draft', 'expired'] as const) expect(turnedDownPlaceIds([request({ status })])).toEqual([]);
});

it('keptItems: a proper, non-empty subset in plan order, else null', () => {
  const scope = [item('a'), item('b'), item('c')];
  expect(places(keptItems(scope, ['c', 'a'])!)).toEqual(['a', 'c']);
  expect(keptItems(scope, ['a', 'b', 'c'])).toBeNull();
  expect(keptItems(scope, ['a', 'x'])).toBeNull();
});
