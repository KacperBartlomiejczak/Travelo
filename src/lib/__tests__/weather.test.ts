import { inDeviceTimeZone } from '../../test/device-time-zone';
import type { WeatherHour } from '../../schemas/weather';
import { forecastDays, weatherCard, weatherPeriod } from '../weather';

describe('forecastDays', () => {
  it.each(['CN', 'CU', 'IR', 'KP', 'SY', 'VN'])('is 0 where Google has no data (%s)', (cc) => {
    expect(forecastDays(cc)).toBe(0);
  });
  it.each(['JP', 'KR'])('is 3 for %s', (cc) => expect(forecastDays(cc)).toBe(3));
  it.each(['PL', 'US', 'PT'])('is 10 elsewhere (%s)', (cc) => expect(forecastDays(cc)).toBe(10));
});

describe('weatherPeriod', () => {
  const trip = { startDate: '2027-01-10', endDate: '2027-01-14' };
  it.each([
    ['PT', '2027-01-01', { kind: 'before', date: '2027-01-10' }],
    ['PT', '2026-12-31', { kind: 'early' }],
    ['JP', '2027-01-08', { kind: 'before', date: '2027-01-10' }],
    ['JP', '2027-01-07', { kind: 'early' }],
    ['KR', '2027-01-07', { kind: 'early' }],
    ['PT', '2027-01-10', { kind: 'during', date: null }],
    ['PT', '2027-01-14', { kind: 'during', date: null }],
    ['PT', '2027-01-15', { kind: 'none' }],
    ['VN', '2027-01-12', { kind: 'none' }],
    ['VN', '2027-01-05', { kind: 'none' }],
  ])('%s on %s', (countryCode, today, expected) => {
    expect(weatherPeriod({ ...trip, countryCode, today })).toEqual(expected);
  });
  it('one-day trip: during on the day, none after', () => {
    const day = { startDate: '2027-01-10', endDate: '2027-01-10', countryCode: 'PL' };
    expect(weatherPeriod({ ...day, today: '2027-01-10' })).toEqual({ kind: 'during', date: null });
    expect(weatherPeriod({ ...day, today: '2027-01-11' })).toEqual({ kind: 'none' });
  });
  it('counts across a month end', () => {
    expect(weatherPeriod({ startDate: '2027-03-02', endDate: '2027-03-03', countryCode: 'PL', today: '2027-02-21' })).toEqual({
      kind: 'before',
      date: '2027-03-02',
    });
  });
});

const pad = (n: number) => String(n).padStart(2, '0');
/** Consecutive hours from a local date/hour with a fixed offset; temps and rain from arrays. */
function hours(start: string, offset: string, temps: number[], rain: number[] = []): WeatherHour[] {
  const base = Date.parse(`${start}:00:00${offset}`);
  const sign = offset[0] === '-' ? -1 : 1;
  const offMs = sign * (Number(offset.slice(1, 3)) * 60 + Number(offset.slice(4, 6))) * 60_000;
  return temps.map((t, i) => {
    const local = new Date(base + i * 3_600_000 + offMs);
    const iso = `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}T${pad(local.getUTCHours())}:00:00${offset}`;
    return { time: iso, temperatureC: t, feelsLikeC: t, condition: 'clear', isDaytime: true, rainChance: rain[i] ?? 0 };
  });
}
const at = (iso: string) => new Date(iso);
const hh = (h: WeatherHour) => h.time.slice(11, 16);

describe('weatherCard during', () => {
  const day = hours('2027-01-10T08', '+09:00', Array.from({ length: 24 }, (_, i) => i));
  it('at the start of an hour the headline is that hour, points every 3 h, six at most', () => {
    const card = weatherCard(day, 'during', at('2027-01-10T08:00:00+09:00'))!;
    expect(hh(card.headline)).toBe('08:00');
    expect(card.points.map(hh)).toEqual(['08:00', '11:00', '14:00', '17:00', '20:00', '23:00']);
  });
  it('in the middle and at the end of an hour the current hour stays', () => {
    expect(hh(weatherCard(day, 'during', at('2027-01-10T08:30:00+09:00'))!.headline)).toBe('08:00');
    expect(hh(weatherCard(day, 'during', at('2027-01-10T08:59:59+09:00'))!.headline)).toBe('08:00');
    expect(hh(weatherCard(day, 'during', at('2027-01-10T09:00:00+09:00'))!.headline)).toBe('09:00');
  });
  it('drops ended hours of 59-minute-old cached data; works in any phone zone (Los Angeles instant)', () => {
    const card = weatherCard(day, 'during', at('2027-01-09T16:59:00-08:00'))!; // = 09:59 Tokyo
    expect(hh(card.headline)).toBe('09:00');
    expect(card.points[1]!.time).toBe('2027-01-10T12:00:00+09:00');
  });
  it('fewer than 16 hours left gives fewer points; max/min over the rest; crosses midnight', () => {
    const card = weatherCard(day, 'during', at('2027-01-11T00:30:00+09:00'))!; // 8 hours left: 00..07
    expect(card.points.map(hh)).toEqual(['00:00', '03:00', '06:00']);
    expect([card.maxC, card.minC]).toEqual([23, 16]);
  });
  it('max/min come from all hours, not only the points; negatives', () => {
    const temps = Array.from({ length: 24 }, () => -3);
    temps[1] = 4;
    temps[2] = -12;
    const card = weatherCard(hours('2027-01-10T00', '+01:00', temps), 'during', at('2027-01-10T00:10:00+01:00'))!;
    expect([card.maxC, card.minC]).toEqual([4, -12]);
  });
  it('nothing left or empty input is null', () => {
    expect(weatherCard(day, 'during', at('2027-01-11T08:00:00+09:00'))).toBeNull();
    expect(weatherCard([], 'during', at('2027-01-10T08:00:00+09:00'))).toBeNull();
    expect(weatherCard([], 'before', at('2027-01-10T08:00:00+09:00'))).toBeNull();
  });
});

describe('weatherCard before', () => {
  const now = at('2027-01-05T12:00:00+02:00');
  it('points at 07,10,13,16,19,22 and headline 13:00', () => {
    const card = weatherCard(hours('2027-01-10T00', '+01:00', Array.from({ length: 24 }, (_, i) => i)), 'before', now)!;
    expect(card.points.map(hh)).toEqual(['07:00', '10:00', '13:00', '16:00', '19:00', '22:00']);
    expect(hh(card.headline)).toBe('13:00');
    expect([card.maxC, card.minC]).toEqual([23, 0]);
  });
  it('missing 13:00 → first point; missing hours are skipped', () => {
    const day = hours('2027-01-10T00', '+01:00', Array.from({ length: 24 }, (_, i) => i)).filter((h) => !['13', '07'].includes(h.time.slice(11, 13)));
    const card = weatherCard(day, 'before', now)!;
    expect(card.points.map(hh)).toEqual(['10:00', '16:00', '19:00', '22:00']);
    expect(hh(card.headline)).toBe('10:00');
  });
  it('spring DST day (no 02:00) and autumn day (02:00 twice) use the hour from the time string', () => {
    const spring = [...hours('2027-03-28T00', '+01:00', [1, 1]), ...hours('2027-03-28T03', '+02:00', Array.from({ length: 21 }, () => 5))];
    expect(weatherCard(spring, 'before', now)!.points.map(hh)).toEqual(['07:00', '10:00', '13:00', '16:00', '19:00', '22:00']);
    const autumn = [...hours('2027-10-31T00', '+02:00', [1, 1, 1]), ...hours('2027-10-31T02', '+01:00', Array.from({ length: 22 }, () => 5))];
    expect(autumn).toHaveLength(25);
    expect(weatherCard(autumn, 'before', now)!.points.map(hh)).toEqual(['07:00', '10:00', '13:00', '16:00', '19:00', '22:00']);
  });
});

describe('weatherCard rain', () => {
  const now = at('2027-01-10T00:00:00+01:00');
  const day = (rain: number[]) => hours('2027-01-10T00', '+01:00', Array.from({ length: 24 }, () => 5), rain);
  const rainAt = (from: number, to: number, value = 80) => Array.from({ length: 24 }, (_, i) => (i >= from && i <= to ? value : 10));
  it('15..19 rainy → 15:00–20:00', () => {
    expect(weatherCard(day(rainAt(15, 19)), 'before', now)!.rain).toEqual({ start: '15:00', end: '20:00' });
  });
  it('at the start and at the end of the hours', () => {
    expect(weatherCard(day(rainAt(0, 2)), 'during', now)!.rain).toEqual({ start: '00:00', end: '03:00' });
    expect(weatherCard(day(rainAt(22, 23)), 'during', now)!.rain).toEqual({ start: '22:00', end: '00:00' });
  });
  it('first of two runs wins; none → null', () => {
    const rain = rainAt(4, 5);
    rain[10] = 90;
    expect(weatherCard(day(rain), 'during', now)!.rain).toEqual({ start: '04:00', end: '06:00' });
    expect(weatherCard(day(rainAt(0, -1)), 'during', now)!.rain).toBeNull();
  });
  it('exactly 50 counts, 49 does not', () => {
    expect(weatherCard(day(rainAt(8, 8, 50)), 'during', now)!.rain).toEqual({ start: '08:00', end: '09:00' });
    expect(weatherCard(day(rainAt(8, 8, 49)), 'during', now)!.rain).toBeNull();
  });
  it('a run over midnight', () => {
    const h = hours('2027-01-10T20', '+01:00', Array.from({ length: 10 }, () => 5), [0, 0, 60, 60, 60, 60, 0]);
    expect(weatherCard(h, 'during', at('2027-01-10T20:00:00+01:00'))!.rain).toEqual({ start: '22:00', end: '02:00' });
  });
  it('a gap in time breaks the run even when the hours are adjacent in the array', () => {
    const h = day(rainAt(9, 12)).filter((x) => x.time.slice(11, 13) !== '11');
    expect(weatherCard(h, 'during', now)!.rain).toEqual({ start: '09:00', end: '11:00' });
  });
});

describe('weatherCard device time zone', () => {
  it('a phone in another zone sees the same headline, points and rain text', () => {
    const rain = Array.from({ length: 24 }, (_, i) => (i >= 3 && i <= 5 ? 80 : 0));
    const day = hours('2027-01-10T08', '+09:00', Array.from({ length: 24 }, (_, i) => i), rain);
    const now = at('2027-01-10T08:10:00+09:00');
    const view = () => {
      const card = weatherCard(day, 'during', now)!;
      return { headline: hh(card.headline), points: card.points.map(hh), rain: card.rain };
    };
    const expected = { headline: '08:00', points: ['08:00', '11:00', '14:00', '17:00', '20:00', '23:00'], rain: { start: '11:00', end: '14:00' } };
    expect(inDeviceTimeZone('America/Los_Angeles', view)).toEqual(expected);
    expect(inDeviceTimeZone('Europe/Warsaw', view)).toEqual(expected);
  });
});

describe('weatherCard rain over spring DST', () => {
  it('01:00+01:00 then 03:00+02:00 is one run ending at the next hour', () => {
    const h = [...hours('2027-03-28T00', '+01:00', [5, 5], [0, 70]), ...hours('2027-03-28T03', '+02:00', [5, 5, 5], [70, 70, 0])];
    expect(weatherCard(h, 'during', at('2027-03-28T00:00:00+01:00'))!.rain).toEqual({ start: '01:00', end: '05:00' });
  });
});
