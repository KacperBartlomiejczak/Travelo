import i18n from '@/i18n';
import type { FlightSegment } from '@/schemas';

import { directionRoute, formatFlightDuration, formatShortDay, interestGroupCounts, memberInterestGroups } from '../trip-overview';

const TRIP = '0b9e7c4e-6a43-4c4b-9a55-2f6f0f7e1a01';
let n = 0;
function segment(order: number, from: [string, string, string], to: [string, string, string], flightNumber?: string): FlightSegment {
  n += 1;
  return {
    id: `7c2d9e1f-3a4b-4c5d-8e6f-${String(n).padStart(12, '0')}`,
    tripId: TRIP,
    direction: 'outbound',
    order,
    ...(flightNumber ? { flightNumber } : {}),
    fromIata: from[0],
    departAt: from[1],
    departTz: from[2],
    toIata: to[0],
    arriveAt: to[1],
    arriveTz: to[2],
  };
}

describe('directionRoute', () => {
  it('is null for a direction without segments', () => {
    expect(directionRoute([])).toBeNull();
  });

  it('merges the segments in their order: first origin to last destination, via the stops, total time and day shift', () => {
    const route = directionRoute([
      segment(1, ['DOH', '2027-07-15T02:00:00+03:00', 'Asia/Qatar'], ['CGK', '2027-07-15T13:25:00+07:00', 'Asia/Jakarta'], 'QR 956'),
      segment(0, ['WAW', '2027-07-14T15:25:00+02:00', 'Europe/Warsaw'], ['DOH', '2027-07-14T22:00:00+03:00', 'Asia/Qatar'], 'QR 260'),
    ]);
    expect(route).toEqual({
      from: 'WAW',
      to: 'CGK',
      departLocal: '2027-07-14T15:25',
      arriveLocal: '2027-07-15T13:25',
      minutes: 17 * 60,
      via: ['DOH'],
      flightNumbers: ['QR 260', 'QR 956'],
      stops: 1,
      dayOffset: 1,
    });
  });

  it('computes the route chronologically when `order` disagrees with departure time (imported legs appended later)', () => {
    const route = directionRoute([
      segment(0, ['DOH', '2027-07-15T02:00:00+03:00', 'Asia/Qatar'], ['CGK', '2027-07-15T13:25:00+07:00', 'Asia/Jakarta'], 'QR 956'),
      segment(1, ['WAW', '2027-07-14T15:25:00+02:00', 'Europe/Warsaw'], ['DOH', '2027-07-14T22:00:00+03:00', 'Asia/Qatar'], 'QR 260'),
    ]);
    expect(route).toEqual({
      from: 'WAW',
      to: 'CGK',
      departLocal: '2027-07-14T15:25',
      arriveLocal: '2027-07-15T13:25',
      minutes: 17 * 60,
      via: ['DOH'],
      flightNumbers: ['QR 260', 'QR 956'],
      stops: 1,
      dayOffset: 1,
    });
  });

  it('falls back to `order` when departure times are equal', () => {
    const route = directionRoute([
      segment(1, ['BBB', '2027-07-14T10:00:00+00:00', 'UTC'], ['CCC', '2027-07-14T12:00:00+00:00', 'UTC'], 'B'),
      segment(0, ['AAA', '2027-07-14T10:00:00+00:00', 'UTC'], ['BBB', '2027-07-14T11:00:00+00:00', 'UTC'], 'A'),
    ]);
    expect(route).toMatchObject({ from: 'AAA', to: 'CCC', via: ['BBB'], flightNumbers: ['A', 'B'] });
  });

  it('has no stops, no via and no flight numbers for a direct flight without numbers', () => {
    const route = directionRoute([segment(0, ['BKK', '2026-11-15T09:00:00+07:00', 'Asia/Bangkok'], ['WAW', '2026-11-15T17:00:00+01:00', 'Europe/Warsaw'])]);
    expect(route).toMatchObject({ via: [], flightNumbers: [], stops: 0, dayOffset: 0, minutes: 14 * 60 });
  });
});

describe('interestGroupCounts', () => {
  it('counts each person once per interest group, most shared first, ties in group order, empty groups left out', () => {
    expect(
      interestGroupCounts([
        ['local_cuisine', 'street_food', 'museums'],
        ['cafes_desserts', 'nightlife'],
        [],
      ]),
    ).toEqual([
      { group: 'food', count: 2 },
      { group: 'fun', count: 1 },
      { group: 'culture', count: 1 },
    ]);
  });

  it('is empty when nobody has interests', () => {
    expect(interestGroupCounts([[], []])).toEqual([]);
  });
});

describe('formatShortDay', () => {
  it('names the weekday and the date of a wall-clock time', () => {
    expect(formatShortDay('2027-07-14T15:25', 'en')).toBe('Wed, Jul 14');
    expect(formatShortDay('2027-07-14T15:25', 'pl')).toBe('śr., 14 lip');
  });
  it('puts the day before the month in Indonesian', () => {
    expect(formatShortDay('2027-07-14T15:25', 'id')).toMatch(/14 Jul$/);
  });
});

describe('formatFlightDuration', () => {
  it('zero-pads minutes when there are hours, and keeps minutes-only under one hour (O9)', async () => {
    await i18n.changeLanguage('en');
    expect(formatFlightDuration(17 * 60, i18n.t)).toBe('17h 00m');
    expect(formatFlightDuration(10 * 60 + 5, i18n.t)).toBe('10h 05m');
    expect(formatFlightDuration(45, i18n.t)).toBe('45m');
    await i18n.changeLanguage('pl');
    expect(formatFlightDuration(14 * 60, i18n.t)).toBe('14 godz. 00 min');
    expect(formatFlightDuration(20 * 60 + 45, i18n.t)).toBe('20 godz. 45 min');
    expect(formatFlightDuration(45, i18n.t)).toBe('45 min');
  });
});

describe('memberInterestGroups', () => {
  it('returns distinct groups in schema order for a person', () => {
    expect(memberInterestGroups(['local_cuisine', 'street_food', 'museums'])).toEqual(['culture', 'food']);
    expect(memberInterestGroups([])).toEqual([]);
  });
});
