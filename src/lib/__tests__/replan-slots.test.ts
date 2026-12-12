import { slotsFrom } from '@/lib/replan-slots';

const at = (h: number, m: number) => new Date(2026, 11, 9, h, m);

describe('slotsFrom', () => {
  it.each([
    [8, 0, ['morning', 'afternoon', 'evening']],
    [11, 59, ['morning', 'afternoon', 'evening']],
    [12, 0, ['afternoon', 'evening']],
    [16, 59, ['afternoon', 'evening']],
    [17, 0, ['evening']],
    [23, 30, ['evening']],
  ])('%i:%i → %j', (h, m, expected) => {
    expect(slotsFrom(at(h, m))).toEqual(expected);
  });
});
