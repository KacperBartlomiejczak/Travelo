import type { z } from 'zod';

import {
  AddFlightsInputSchema,
  BudgetStepInputSchema,
  CreateTripInputSchema,
  DEFAULT_COVER,
  FlightsStepInputSchema,
  FriendInputSchema,
  FriendsStepInputSchema,
  MAX_COMPANIONS,
  MAX_TICKET_SEGMENTS,
  SegmentInputSchema,
  TripDetailsInputSchema,
} from '@/schemas';

type Segment = z.input<typeof SegmentInputSchema>;

const WAW_DXB: Segment = {
  fromIata: 'WAW',
  departTz: 'Europe/Warsaw',
  toIata: 'DXB',
  arriveTz: 'Asia/Dubai',
  departAt: '2026-11-02T10:00',
  arriveAt: '2026-11-02T18:30',
};
const DXB_BKK: Segment = {
  fromIata: 'DXB',
  departTz: 'Asia/Dubai',
  toIata: 'BKK',
  arriveTz: 'Asia/Bangkok',
  departAt: '2026-11-03T03:30',
  arriveAt: '2026-11-03T12:45',
};
const BKK_WAW: Segment = {
  fromIata: 'BKK',
  departTz: 'Asia/Bangkok',
  toIata: 'WAW',
  arriveTz: 'Europe/Warsaw',
  departAt: '2026-11-15T09:00',
  arriveAt: '2026-11-15T17:00',
};

const USER_A = '3f2b8c1e-5a4d-4e7f-9b6a-1c2d3e4f5a6b';
const CODE_A = 'K7QX2M';
const CODE_B = 'NPRSTU';

const flights = { outbound: [WAW_DXB, DXB_BKK], return: [BKK_WAW], companionCount: 2 };

function issues(result: { success: boolean; error?: z.ZodError }) {
  return (result.error?.issues ?? []).map((issue) => ({ path: issue.path, message: issue.message }));
}

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-10-04T12:00:00+02:00') });
});

afterEach(() => {
  jest.useRealTimers();
});

describe('SegmentInput', () => {
  it('accepts a segment with or without a flight number', () => {
    expect(SegmentInputSchema.safeParse(WAW_DXB).success).toBe(true);
    expect(SegmentInputSchema.safeParse({ ...WAW_DXB, flightNumber: 'EK180' }).success).toBe(true);
  });

  it('treats an empty flight number as no flight number', () => {
    expect(SegmentInputSchema.parse({ ...WAW_DXB, flightNumber: '  ' }).flightNumber).toBeUndefined();
  });

  it('accepts an overnight flight that lands earlier on the local clock', () => {
    const wawJfk: Segment = {
      fromIata: 'WAW',
      departTz: 'Europe/Warsaw',
      toIata: 'JFK',
      arriveTz: 'America/New_York',
      departAt: '2026-11-02T23:30',
      arriveAt: '2026-11-03T02:10',
    };
    expect(SegmentInputSchema.safeParse(wawJfk).success).toBe(true);
  });

  it('rejects an arrival before the departure (compared as instants)', () => {
    // 15:00 in Dubai is 12:00 in Warsaw, i.e. before the 13:00 Warsaw departure.
    const result = SegmentInputSchema.safeParse({ ...WAW_DXB, departAt: '2026-11-02T13:00', arriveAt: '2026-11-02T15:00' });
    expect(issues(result)).toEqual([{ path: ['arriveAt'], message: 'validation.arrivalBeforeDeparture' }]);
  });

  it('rejects the same airport on both ends', () => {
    const result = SegmentInputSchema.safeParse({ ...WAW_DXB, toIata: 'WAW', arriveTz: 'Europe/Warsaw' });
    expect(issues(result)).toEqual([{ path: ['toIata'], message: 'validation.sameAirport' }]);
  });

  describe('times skipped when clocks go forward (Warsaw, 28 Mar 2027 02:00 → 03:00)', () => {
    const krkWaw: Segment = {
      fromIata: 'KRK',
      departTz: 'Europe/Warsaw',
      toIata: 'WAW',
      arriveTz: 'Europe/Warsaw',
      departAt: '2027-03-28T01:45',
      arriveAt: '2027-03-28T02:30',
    };

    it('rejects an arrival time that does not exist', () => {
      const result = SegmentInputSchema.safeParse(krkWaw);
      expect(issues(result)).toEqual([{ path: ['arriveAt'], message: 'validation.timeDoesNotExist' }]);
    });

    it('rejects a departure time that does not exist', () => {
      const result = SegmentInputSchema.safeParse({ ...WAW_DXB, departAt: '2027-03-28T02:30', arriveAt: '2027-03-28T12:00' });
      expect(issues(result)).toEqual([{ path: ['departAt'], message: 'validation.timeDoesNotExist' }]);
    });

    it('does not also compare the times when one does not exist', () => {
      // Read as 03:45, the departure would look later than the 03:15 arrival.
      const result = SegmentInputSchema.safeParse({ ...krkWaw, departAt: '2027-03-28T02:45', arriveAt: '2027-03-28T03:15' });
      expect(issues(result)).toEqual([{ path: ['departAt'], message: 'validation.timeDoesNotExist' }]);
    });
  });

  it('rejects an impossible calendar date as a missing date-time', () => {
    const result = SegmentInputSchema.safeParse({ ...WAW_DXB, departAt: '2027-02-31T10:00', arriveAt: '2027-03-01T18:30' });
    expect(issues(result)).toEqual([{ path: ['departAt'], message: 'validation.dateTimeRequired' }]);
  });

  it('reports missing airports and times with i18n keys', () => {
    const result = SegmentInputSchema.safeParse({ ...WAW_DXB, fromIata: '', departAt: '' });
    expect(issues(result)).toEqual(
      expect.arrayContaining([
        { path: ['fromIata'], message: 'validation.airportRequired' },
        { path: ['departAt'], message: 'validation.dateTimeRequired' },
      ]),
    );
  });
});

describe('FlightsStepInput', () => {
  it('accepts outbound with a layover, a return and companions', () => {
    expect(FlightsStepInputSchema.safeParse(flights).success).toBe(true);
  });

  it('accepts a departure today', () => {
    const today = { ...WAW_DXB, departAt: '2026-10-04T22:00', arriveAt: '2026-10-05T06:30' };
    expect(FlightsStepInputSchema.safeParse({ ...flights, outbound: [today], return: [BKK_WAW] }).success).toBe(true);
  });

  it('accepts an open-jaw trip (return from a different airport)', () => {
    const fromHkt = { ...BKK_WAW, fromIata: 'HKT', departTz: 'Asia/Bangkok' };
    expect(FlightsStepInputSchema.safeParse({ ...flights, return: [fromHkt] }).success).toBe(true);
  });

  it.each([0, MAX_COMPANIONS])('accepts %p companions', (companionCount) => {
    expect(FlightsStepInputSchema.safeParse({ ...flights, companionCount }).success).toBe(true);
  });

  it.each([-1, MAX_COMPANIONS + 1, 1.5])('rejects %p companions', (companionCount) => {
    expect(FlightsStepInputSchema.safeParse({ ...flights, companionCount }).success).toBe(false);
  });

  it('allows up to 19 companions (group of 20)', () => {
    expect(MAX_COMPANIONS).toBe(19);
  });

  it('requires at least one outbound and one return segment', () => {
    expect(FlightsStepInputSchema.safeParse({ ...flights, outbound: [] }).success).toBe(false);
    expect(FlightsStepInputSchema.safeParse({ ...flights, return: [] }).success).toBe(false);
  });

  it('rejects a layover segment that departs from another airport than the previous arrival', () => {
    const fromAuh = { ...DXB_BKK, fromIata: 'AUH' };
    const result = FlightsStepInputSchema.safeParse({ ...flights, outbound: [WAW_DXB, fromAuh] });
    expect(issues(result)).toEqual([{ path: ['outbound', 1, 'fromIata'], message: 'validation.layoverAirportMismatch' }]);
  });

  it('rejects a layover segment that departs before the previous one lands', () => {
    const tooEarly = { ...DXB_BKK, departAt: '2026-11-02T18:00' };
    const result = FlightsStepInputSchema.safeParse({ ...flights, outbound: [WAW_DXB, tooEarly] });
    expect(issues(result)).toEqual([
      { path: ['outbound', 1, 'departAt'], message: 'validation.departsBeforePreviousArrival' },
    ]);
  });

  it('checks the chain inside the return as well', () => {
    const bkkDoh = { ...BKK_WAW, toIata: 'DOH', arriveTz: 'Asia/Qatar', arriveAt: '2026-11-15T13:00' };
    const fromAuh = { ...BKK_WAW, fromIata: 'AUH', departTz: 'Asia/Dubai', departAt: '2026-11-15T16:00', arriveAt: '2026-11-15T20:00' };
    const result = FlightsStepInputSchema.safeParse({ ...flights, return: [bkkDoh, fromAuh] });
    expect(issues(result)).toEqual([{ path: ['return', 1, 'fromIata'], message: 'validation.layoverAirportMismatch' }]);
  });

  it('reports a time that does not exist on its segment and adds no chain or return issues', () => {
    // LHR → WAW lands at 02:30 on the night Warsaw skips 02:00–02:59.
    const lhrWaw: Segment = {
      fromIata: 'LHR',
      departTz: 'Europe/London',
      toIata: 'WAW',
      arriveTz: 'Europe/Warsaw',
      departAt: '2027-03-27T22:00',
      arriveAt: '2027-03-28T02:30',
    };
    const wawBkk: Segment = {
      fromIata: 'WAW',
      departTz: 'Europe/Warsaw',
      toIata: 'BKK',
      arriveTz: 'Asia/Bangkok',
      departAt: '2027-03-28T06:00',
      arriveAt: '2027-03-28T21:00',
    };
    const back = { ...BKK_WAW, departAt: '2027-04-05T09:00', arriveAt: '2027-04-05T15:00' };
    const result = FlightsStepInputSchema.safeParse({ ...flights, outbound: [lhrWaw, wawBkk], return: [back] });
    expect(issues(result)).toEqual([{ path: ['outbound', 0, 'arriveAt'], message: 'validation.timeDoesNotExist' }]);
  });

  it('rejects a return that departs before the outbound lands', () => {
    const early = { ...BKK_WAW, departAt: '2026-11-03T10:00', arriveAt: '2026-11-03T16:00' };
    const result = FlightsStepInputSchema.safeParse({ ...flights, return: [early] });
    expect(issues(result)).toEqual([{ path: ['return', 0, 'departAt'], message: 'validation.returnBeforeOutbound' }]);
  });

  it('judges "today" at the departure airport, not on the device', () => {
    // At 10:59 UTC it is 23:59 on 10-04 in Auckland (UTC+13), so a departure dated 10-04 there is today.
    jest.setSystemTime(new Date('2026-10-04T10:59:00Z'));
    const akl = {
      fromIata: 'AKL',
      departTz: 'Pacific/Auckland',
      toIata: 'SYD',
      arriveTz: 'Australia/Sydney',
      departAt: '2026-10-04T23:30',
      arriveAt: '2026-10-05T01:00',
    };
    expect(FlightsStepInputSchema.safeParse({ ...flights, outbound: [akl], return: [BKK_WAW] }).success).toBe(true);
    // At 11:01 UTC it is 10-05 in Auckland, so a departure dated 10-04 there is in the past.
    jest.setSystemTime(new Date('2026-10-04T11:01:00Z'));
    const lateAkl = { ...akl, departAt: '2026-10-04T23:58', arriveAt: '2026-10-05T01:30' };
    const result = FlightsStepInputSchema.safeParse({ ...flights, outbound: [lateAkl], return: [BKK_WAW] });
    expect(issues(result)).toEqual([{ path: ['outbound', 0, 'departAt'], message: 'validation.departureInPast' }]);
  });

  it('rejects a first departure in the past (D15)', () => {
    const yesterday = { ...WAW_DXB, departAt: '2026-10-03T10:00', arriveAt: '2026-10-03T18:30' };
    const result = FlightsStepInputSchema.safeParse({ ...flights, outbound: [yesterday], return: [BKK_WAW] });
    expect(issues(result)).toEqual([{ path: ['outbound', 0, 'departAt'], message: 'validation.departureInPast' }]);
  });
});

describe('FriendInput', () => {
  it('accepts a friend with interests', () => {
    expect(FriendInputSchema.safeParse({ displayName: 'Kasia', interests: ['beaches'] }).success).toBe(true);
  });

  it('requires at least one interest for a friend without a code (friends-edit D5)', () => {
    const result = FriendInputSchema.safeParse({ displayName: 'Ola', interests: [] });
    expect(issues(result)).toEqual([{ path: ['interests'], message: 'validation.interestsRequired' }]);
    expect(FriendInputSchema.safeParse({ displayName: 'Ola', interests: [], friendCode: null }).success).toBe(false);
  });

  it('accepts a friend with a code and no interests: they come from the account', () => {
    expect(FriendInputSchema.safeParse({ displayName: 'kacper_b', interests: [], friendCode: CODE_A }).success).toBe(true);
  });

  it('reports a missing name and missing interests together, each at its own path', () => {
    const result = FriendInputSchema.safeParse({ displayName: '  ', interests: [] });
    expect(issues(result)).toEqual(
      expect.arrayContaining([
        { path: ['displayName'], message: 'validation.nameRequired' },
        { path: ['interests'], message: 'validation.interestsRequired' },
      ]),
    );
  });

  it('trims the name and rejects an empty one', () => {
    expect(FriendInputSchema.parse({ displayName: ' Ola ', interests: ['beaches'] }).displayName).toBe('Ola');
    const result = FriendInputSchema.safeParse({ displayName: '  ', interests: ['beaches'] });
    expect(issues(result)).toEqual([{ path: ['displayName'], message: 'validation.nameRequired' }]);
  });

  it('rejects a name longer than 40 characters and unknown interests', () => {
    expect(FriendInputSchema.safeParse({ displayName: 'a'.repeat(41), interests: ['beaches'] }).success).toBe(false);
    expect(FriendInputSchema.safeParse({ displayName: 'Ola', interests: ['knitting'] }).success).toBe(false);
  });

  it('defaults friendCode to null (a friend without an account)', () => {
    expect(FriendInputSchema.parse({ displayName: 'Ola', interests: ['beaches'] }).friendCode).toBeNull();
  });

  it('accepts the friend code of a friend found by it, and rejects anything that is not a friend code', () => {
    expect(FriendInputSchema.parse({ displayName: 'kacper_b', interests: [], friendCode: CODE_A }).friendCode).toBe(CODE_A);
    for (const bad of ['k7qx2m', 'K7QX2', 'K7QX2MM', 'K7QX20', '', USER_A]) {
      expect(FriendInputSchema.safeParse({ displayName: 'Ola', interests: ['beaches'], friendCode: bad }).success).toBe(false);
    }
  });

  it('no longer carries a userId: the app never sends an account id', () => {
    const parsed = FriendInputSchema.parse({ displayName: 'Ola', interests: ['beaches'], userId: USER_A });
    expect('userId' in parsed).toBe(false);
  });
});

describe('FriendsStepInput (friend-invite)', () => {
  const linked = (friendCode: string | null, displayName = 'Friend') => ({ displayName, interests: ['beaches'], friendCode });

  it('rejects two friends with the same friendCode, on the later one', () => {
    const result = FriendsStepInputSchema.safeParse({ friends: [linked(CODE_A, 'a'), linked(null), linked(CODE_A, 'b')] });
    expect(issues(result)).toEqual([{ path: ['friends', 2, 'friendCode'], message: 'validation.friendDuplicate' }]);
  });

  it('accepts several friends without an account', () => {
    expect(FriendsStepInputSchema.safeParse({ friends: [linked(null, 'a'), linked(null, 'b')] }).success).toBe(true);
  });

  it('requires interests of every friend without a code, at the path of that friend (friends-edit D5)', () => {
    const result = FriendsStepInputSchema.safeParse({
      friends: [{ displayName: 'Kasia', interests: ['beaches'] }, { displayName: 'Ola', interests: [] }, { displayName: 'kacper_b', interests: [], friendCode: CODE_A }],
    });
    expect(issues(result)).toEqual([{ path: ['friends', 1, 'interests'], message: 'validation.interestsRequired' }]);
  });

  it('accepts two different linked friends', () => {
    expect(FriendsStepInputSchema.safeParse({ friends: [linked(CODE_A, 'a'), linked(CODE_B, 'b')] }).success).toBe(true);
  });
});

describe('BudgetStepInput', () => {
  const shared = { mode: 'shared', currency: 'EUR', organizerDailyMinor: 10000, friendDailyMinor: [10000, 10000] };

  it('accepts shared mode with equal amounts', () => {
    expect(BudgetStepInputSchema.safeParse(shared).success).toBe(true);
  });

  it('accepts individual mode with different amounts', () => {
    expect(BudgetStepInputSchema.safeParse({ ...shared, mode: 'individual', friendDailyMinor: [5000, 20000] }).success).toBe(true);
  });

  it('accepts a solo budget with no friends', () => {
    expect(BudgetStepInputSchema.safeParse({ ...shared, friendDailyMinor: [] }).success).toBe(true);
  });

  it('rejects shared mode when a friend amount differs from the organizer', () => {
    const result = BudgetStepInputSchema.safeParse({ ...shared, friendDailyMinor: [10000, 5000] });
    expect(issues(result)).toEqual([{ path: ['friendDailyMinor', 1], message: 'validation.budgetSharedMismatch' }]);
  });

  it('rejects a zero organizer amount', () => {
    const result = BudgetStepInputSchema.safeParse({ ...shared, organizerDailyMinor: 0, friendDailyMinor: [] });
    expect(issues(result)).toEqual([{ path: ['organizerDailyMinor'], message: 'validation.amountPositive' }]);
  });

  it('rejects a zero friend amount in individual mode', () => {
    const result = BudgetStepInputSchema.safeParse({ ...shared, mode: 'individual', friendDailyMinor: [0, 5000] });
    expect(issues(result)).toEqual([{ path: ['friendDailyMinor', 0], message: 'validation.amountPositive' }]);
  });

  it('rejects an unknown mode and a lowercase currency', () => {
    expect(BudgetStepInputSchema.safeParse({ ...shared, mode: 'split' }).success).toBe(false);
    expect(BudgetStepInputSchema.safeParse({ ...shared, currency: 'eur' }).success).toBe(false);
  });
});

describe('TripDetailsInput', () => {
  const COVER_UUID = '5b1f0f6a-2c7d-4a8e-9b3c-1d2e3f4a5b6c';

  it.each([
    ['a preset', 'preset:bali'],
    ['the default preset', DEFAULT_COVER],
    ['a stored gallery cover', `photo:${COVER_UUID}`],
    ['a gallery photo picked but not sent yet', 'file:///cache/cover.jpg'],
  ])('accepts a name with %s as the cover', (_, coverImageUri) => {
    const details = { name: 'Barcelona', coverImageUri };
    expect(TripDetailsInputSchema.parse(details)).toEqual(details);
  });

  it('requires a cover (trip-covers D1)', () => {
    expect(TripDetailsInputSchema.safeParse({ name: 'Kraków → Barcelona' }).success).toBe(false);
  });

  it('trims the name', () => {
    expect(TripDetailsInputSchema.parse({ name: '  Majówka  ', coverImageUri: DEFAULT_COVER }).name).toBe('Majówka');
  });

  it.each([
    ['empty', ''],
    ['whitespace-only', '   '],
  ])('rejects a name that is %s', (_, name) => {
    expect(issues(TripDetailsInputSchema.safeParse({ name, coverImageUri: DEFAULT_COVER }))).toEqual([
      { path: ['name'], message: 'validation.tripNameRequired' },
    ]);
  });

  it('accepts 60 characters and rejects 61', () => {
    expect(TripDetailsInputSchema.safeParse({ name: 'a'.repeat(60), coverImageUri: DEFAULT_COVER }).success).toBe(true);
    expect(issues(TripDetailsInputSchema.safeParse({ name: 'a'.repeat(61), coverImageUri: DEFAULT_COVER }))).toEqual([
      { path: ['name'], message: 'validation.tripNameTooLong' },
    ]);
  });

  it.each([
    ['empty', ''],
    ['an unknown preset', 'preset:paris'],
    ['an uppercase gallery id', `photo:${COVER_UUID.toUpperCase()}`],
    ['a web address', 'https://example.com/cover.jpg'],
    ['a content URI', 'content://media/external/images/1'],
    ['a bare file:// with no path', 'file://'],
  ])('rejects a cover that is %s', (_, coverImageUri) => {
    expect(TripDetailsInputSchema.safeParse({ name: 'Barcelona', coverImageUri }).success).toBe(false);
  });
});

describe('CreateTripInput', () => {
  const input = {
    flights,
    friends: {
      friends: [
        { displayName: 'Kasia', interests: ['beaches'] },
        { displayName: 'Ola', interests: ['museums'] },
      ],
    },
    budget: { mode: 'shared', currency: 'THB', organizerDailyMinor: 100000, friendDailyMinor: [100000, 100000] },
    details: { name: 'Warszawa → Bangkok', coverImageUri: DEFAULT_COVER },
  };

  it('accepts a complete wizard', () => {
    expect(CreateTripInputSchema.safeParse(input).success).toBe(true);
  });

  it('accepts a wizard with a linked friend and keeps the friendCode', () => {
    const linked = {
      ...input,
      friends: { friends: [{ displayName: 'kacper_b', interests: ['beaches'], friendCode: CODE_A }, input.friends.friends[1]] },
    };
    const result = CreateTripInputSchema.safeParse(linked);
    expect(result.success).toBe(true);
    expect(result.data?.friends.friends.map((friend) => friend.friendCode)).toEqual([CODE_A, null]);
  });

  it('rejects the same linked friend twice', () => {
    const twice = {
      ...input,
      friends: { friends: [{ displayName: 'a', interests: [], friendCode: CODE_A }, { displayName: 'b', interests: [], friendCode: CODE_A }] },
    };
    expect(issues(CreateTripInputSchema.safeParse(twice))).toEqual([
      { path: ['friends', 'friends', 1, 'friendCode'], message: 'validation.friendDuplicate' },
    ]);
  });

  it('rejects a wizard where a friend without a code has no interests, at that friend', () => {
    const missing = { ...input, friends: { friends: [input.friends.friends[0], { displayName: 'Ola', interests: [] }] } };
    expect(issues(CreateTripInputSchema.safeParse(missing))).toEqual([
      { path: ['friends', 'friends', 1, 'interests'], message: 'validation.interestsRequired' },
    ]);
  });

  it('accepts a solo trip with no friends', () => {
    const solo = {
      ...input,
      flights: { ...flights, companionCount: 0 },
      friends: { friends: [] },
      budget: { ...input.budget, friendDailyMinor: [] },
    };
    expect(CreateTripInputSchema.safeParse(solo).success).toBe(true);
  });

  it('rejects a budget with a different number of friend amounts than friends', () => {
    const result = CreateTripInputSchema.safeParse({ ...input, budget: { ...input.budget, friendDailyMinor: [100000] } });
    expect(issues(result)).toEqual([{ path: ['budget', 'friendDailyMinor'], message: 'validation.friendCountMismatch' }]);
  });

  it('rejects a friend count different from the companion count', () => {
    const result = CreateTripInputSchema.safeParse({ ...input, flights: { ...flights, companionCount: 3 } });
    expect(issues(result)).toEqual([{ path: ['friends', 'friends'], message: 'validation.friendCountMismatch' }]);
  });

  it('requires the trip details', () => {
    const { details: _omit, ...withoutDetails } = input;
    expect(CreateTripInputSchema.safeParse(withoutDetails).success).toBe(false);
  });
});

describe('AddFlightsInputSchema (ticket-import-gaps #99)', () => {
  const TRIP_ID = '00000000-0000-4000-8000-000000000001';
  const outbound = { ...WAW_DXB, direction: 'outbound' as const };
  const back = { ...BKK_WAW, direction: 'return' as const };

  it('accepts a valid outbound + return set', () => {
    const parsed = AddFlightsInputSchema.parse({ tripId: TRIP_ID, segments: [outbound, back] });
    expect(parsed.segments.map((s) => s.direction)).toEqual(['outbound', 'return']);
    expect(parsed.segments[0]).toEqual(expect.objectContaining({ fromIata: 'WAW', toIata: 'DXB' }));
  });

  it('rejects an empty list', () => {
    expect(AddFlightsInputSchema.safeParse({ tripId: TRIP_ID, segments: [] }).success).toBe(false);
  });

  it('rejects more than MAX_TICKET_SEGMENTS segments', () => {
    const segments = Array.from({ length: MAX_TICKET_SEGMENTS + 1 }, () => outbound);
    expect(AddFlightsInputSchema.safeParse({ tripId: TRIP_ID, segments }).success).toBe(false);
    expect(AddFlightsInputSchema.safeParse({ tripId: TRIP_ID, segments: segments.slice(1) }).success).toBe(true);
  });

  it('rejects the internal direction', () => {
    expect(AddFlightsInputSchema.safeParse({ tripId: TRIP_ID, segments: [{ ...WAW_DXB, direction: 'internal' }] }).success).toBe(false);
  });

  it('rejects an arrival not after the departure', () => {
    const segment = { ...outbound, arriveAt: '2026-11-02T10:00', arriveTz: 'Europe/Warsaw' };
    expect(AddFlightsInputSchema.safeParse({ tripId: TRIP_ID, segments: [segment] }).success).toBe(false);
  });

  it('rejects a trip id that is not a UUID', () => {
    expect(AddFlightsInputSchema.safeParse({ tripId: 'trip-1', segments: [outbound] }).success).toBe(false);
  });
});
