import type { GeneratedReplan } from '../../schemas/day-replan.ts';
import type { PlanSlot } from '../../schemas/trip-plan.ts';
import { validateGeneratedReplan } from '../replan-validate';

const M1 = '11111111-1111-4111-8111-111111111111';
const ctx = {
  candidatePlaceIds: new Set(['a', 'b', 'c', 'kept', 'used']),
  slots: ['afternoon', 'evening'] as PlanSlot[],
  excludedPlaceIds: new Set(['kept', 'used']),
  refs: { P1: 'owner', P2: M1 } as const,
  placeNames: ['Oceanário de Lisboa'],
};
const item = (placeId: string, slot: PlanSlot = 'afternoon', forPeople = ['P1'], reason = 'r') => ({ placeId, slot, reason, forPeople });
const run = (items: GeneratedReplan['items']) => validateGeneratedReplan({ items }, ctx);

describe('validateGeneratedReplan', () => {
  it('maps a valid replan to stored items', () => {
    expect(run([item('a', 'afternoon', ['P1', 'P2']), item('b', 'evening', ['P2'], 'for P2')])).toEqual({
      ok: true,
      items: [
        { placeId: 'a', slot: 'afternoon', reason: 'r', forPeople: ['owner', M1] },
        { placeId: 'b', slot: 'evening', reason: '', forPeople: [M1] },
      ],
    });
  });
  it('empties a reason that names a candidate, keeping the item', () => {
    expect(run([item('a', 'afternoon', ['P1'], 'Visit Oceanario de Lisboa.')])).toEqual({
      ok: true,
      items: [{ placeId: 'a', slot: 'afternoon', reason: '', forPeople: ['owner'] }],
    });
  });
  it.each(['See http://x.example', 'HTTPS: now', 'go to www.x.example'])('empties a reason with a link: %s', (reason) => {
    expect(run([item('a', 'afternoon', ['P1'], reason)])).toMatchObject({ ok: true, items: [{ reason: '' }] });
  });
  it.each([
    ['unknown placeId', [item('zzz')], 'unknown_place'],
    ['slot not allowed', [item('a', 'morning')], 'slot_not_allowed'],
    ['excluded placeId', [item('kept')], 'excluded_place'],
    ['duplicate placeId', [item('a'), item('a', 'evening')], 'duplicate_place'],
    ['unknown person ref', [item('a', 'afternoon', ['P9'])], 'unknown_person'],
    ['more than 6 items', Array.from({ length: 7 }, () => item('a')), 'too_many_items'],
  ])('rejects %s', (_name, items, error) => {
    expect(run(items)).toEqual({ ok: false, error });
  });
});
