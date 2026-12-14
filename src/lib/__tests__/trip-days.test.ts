import { tripDayCount } from '@/lib/trip-days';

describe('tripDayCount', () => {
  it('counts calendar days including the first and last', () => {
    expect(tripDayCount('2026-11-03', '2026-11-15')).toBe(13);
    expect(tripDayCount('2026-11-03', '2026-11-03')).toBe(1);
  });

  it('is not affected by DST changes', () => {
    expect(tripDayCount('2026-10-24', '2026-10-26')).toBe(3);
  });

  it('returns 0 when either date is empty', () => {
    expect(tripDayCount('', '')).toBe(0);
    expect(tripDayCount('', '2026-11-15')).toBe(0);
    expect(tripDayCount('2026-11-03', '')).toBe(0);
  });

  it('returns 0 when either date is invalid or non-parseable', () => {
    expect(tripDayCount('not-a-date', '2026-11-15')).toBe(0);
    expect(tripDayCount('2026-11-03', 'invalid')).toBe(0);
    expect(tripDayCount('2026-13-40', '2026-14-01')).toBe(0);
  });
});
