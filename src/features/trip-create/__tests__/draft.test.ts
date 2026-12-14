import {
  addLayover,
  budgetCurrency,
  budgetCurrencyOptions,
  draftFromTicket,
  isFlightsDraftEmpty,
  withBoardingPass,
  toCreateTripInput,
  tripName,
  emptyDraft,
  emptyFriend,
  emptySegment,
  hasUnresolvedCode,
  withCodeText,
  withCompanionCount,
  withFoundFriend,
  withOutbound,
} from '@/features/trip-create/draft';
import { DEFAULT_COVER } from '@/schemas';
import type { BoardingPass, TicketSegment } from '@/schemas/ticket';

describe('emptyDraft', () => {
  it('starts with one empty outbound and one empty return segment, alone, no budget', () => {
    const draft = emptyDraft();
    expect(draft.outbound).toHaveLength(1);
    expect(draft.return).toHaveLength(1);
    expect(draft.outbound[0]).toEqual({
      key: expect.any(String),
      fromIata: '',
      departTz: '',
      toIata: '',
      arriveTz: '',
      departAt: '',
      arriveAt: '',
    });
    expect(draft.outbound[0].key).not.toBe(draft.return[0].key);
    expect(draft.companionCount).toBe(0);
    expect(draft.friends).toEqual([]);
    expect(draft.budget).toEqual({ mode: 'shared', amountText: '', friendAmountTexts: [], currency: '' });
  });

  it('has no name of its own yet, and starts on the default cover (trip-covers D4, D7)', () => {
    const draft = emptyDraft();
    expect(draft.name).toBeNull();
    expect(draft.coverImageUri).toBe(DEFAULT_COVER);
    expect(DEFAULT_COVER).toBe('preset:auckland');
  });
});

describe('tripName (A2)', () => {
  const krkBcn = {
    ...emptyDraft(),
    outbound: [{ ...emptySegment(), fromIata: 'KRK', departTz: 'Europe/Warsaw', toIata: 'BCN', arriveTz: 'Europe/Madrid' }],
  };

  it('is the default name while the organizer has not typed one', () => {
    expect(tripName(krkBcn)).toBe('Kraków → Barcelona');
  });

  it('follows the flights while it is the default', () => {
    const toLisbon = { ...krkBcn, outbound: [{ ...krkBcn.outbound[0], toIata: 'LIS', arriveTz: 'Europe/Lisbon' }] };
    expect(tripName(toLisbon)).toBe('Kraków → Lisbon');
  });

  it('is what the organizer typed, even when the flights change or it is empty', () => {
    expect(tripName({ ...krkBcn, name: 'Majówka' })).toBe('Majówka');
    expect(tripName({ ...krkBcn, name: '' })).toBe('');
  });
});

describe('withCompanionCount', () => {
  it('adds an empty friend per companion', () => {
    const draft = withCompanionCount(emptyDraft(), 3);
    expect(draft.companionCount).toBe(3);
    expect(draft.friends).toEqual([emptyFriend(), emptyFriend(), emptyFriend()]);
  });

  it('keeps already-filled friends when the count changes (D10)', () => {
    const three = withCompanionCount(emptyDraft(), 3);
    three.friends[0] = { displayName: 'Kasia', interests: ['beaches'] };
    three.friends[1] = { displayName: 'Ola', interests: [] };
    const two = withCompanionCount(three, 2);
    expect(two.friends.map((friend) => friend.displayName)).toEqual(['Kasia', 'Ola']);
    expect(withCompanionCount(two, 4).friends.map((friend) => friend.displayName)).toEqual(['Kasia', 'Ola', '', '']);
  });

  it('trims and resizes the per-friend budget amounts with the count, so a removed friend never pre-fills a new one', () => {
    const three = withCompanionCount(emptyDraft(), 3);
    three.budget = { ...three.budget, friendAmountTexts: ['100', '200', '300'] };
    const one = withCompanionCount(three, 1);
    expect(one.budget.friendAmountTexts).toEqual(['100']);
    expect(withCompanionCount(one, 3).budget.friendAmountTexts).toEqual(['100', '', '']);
  });

  it('does not change the draft it was given', () => {
    const draft = emptyDraft();
    withCompanionCount(draft, 2);
    expect(draft.friends).toEqual([]);
  });

  it('keeps the code state of a friend when the count changes (friend-invite)', () => {
    const three = withCompanionCount(emptyDraft(), 3);
    three.friends[0] = withFoundFriend(emptyFriend(), '5ZMRX8', { username: 'ola_b', interests: ['museums'] });
    three.friends[1] = withCodeText(emptyFriend(), 'K7PQ');
    const two = withCompanionCount(three, 2);
    expect(two.friends[0]).toEqual({ displayName: 'ola_b', interests: ['museums'], friendCode: '5ZMRX8', codeText: '5ZMRX8' });
    expect(two.friends[1].codeText).toBe('K7PQ');
    expect(withCompanionCount(two, 3).friends[2]).toEqual(emptyFriend());
  });
});

describe('friend code state', () => {
  const OLA = { username: 'ola_b', interests: ['museums' as const, 'beaches' as const] };

  it('an empty friend has no name, no interests and no code', () => {
    expect(emptyFriend()).toEqual({ displayName: '', interests: [], friendCode: null, codeText: '' });
  });

  it('withFoundFriend takes the nick and the interests of the account and remembers the code', () => {
    const typed = { ...withCodeText(emptyFriend(), '5ZMRX8'), displayName: 'Ola z pracy', interests: ['cycling' as const] };
    expect(withFoundFriend(typed, '5ZMRX8', OLA)).toEqual({
      displayName: 'ola_b',
      interests: ['museums', 'beaches'],
      friendCode: '5ZMRX8',
      codeText: '5ZMRX8',
    });
  });

  it('editing the code of a found friend returns an empty manual card (D9)', () => {
    const found = withFoundFriend(emptyFriend(), '5ZMRX8', OLA);
    expect(withCodeText(found, '5ZMRX')).toEqual({ displayName: '', interests: [], friendCode: null, codeText: '5ZMRX' });
    expect(withCodeText(found, '')).toEqual(emptyFriend());
  });

  it('editing the code of a friend that was not found keeps the typed name and interests (D9)', () => {
    const manual = { ...emptyFriend(), displayName: 'Kasia', interests: ['beaches' as const], codeText: 'ABCDEF' };
    expect(withCodeText(manual, 'ABCDE')).toEqual({ displayName: 'Kasia', interests: ['beaches'], friendCode: null, codeText: 'ABCDE' });
  });

  it('a code is unresolved when something is typed in it and no friend was found for it (D13)', () => {
    expect(hasUnresolvedCode(emptyFriend())).toBe(false);
    expect(hasUnresolvedCode(withCodeText(emptyFriend(), '  '))).toBe(false);
    expect(hasUnresolvedCode(withCodeText(emptyFriend(), 'AB'))).toBe(true);
    expect(hasUnresolvedCode(withCodeText(emptyFriend(), 'ABCDEF'))).toBe(true);
    expect(hasUnresolvedCode(withFoundFriend(emptyFriend(), '5ZMRX8', OLA))).toBe(false);
    // A friend written the way older code did (no code fields at all) has nothing unresolved.
    expect(hasUnresolvedCode({ displayName: 'Kasia', interests: [] })).toBe(false);
  });
});

describe('addLayover', () => {
  it('adds a segment that departs from where the last one landed', () => {
    const segments = [{ ...emptySegment(), fromIata: 'WAW', departTz: 'Europe/Warsaw', toIata: 'DXB', arriveTz: 'Asia/Dubai' }];
    expect(addLayover(segments)).toEqual([
      segments[0],
      { ...emptySegment(), key: expect.any(String), fromIata: 'DXB', departTz: 'Asia/Dubai' },
    ]);
  });
});

describe('withOutbound (D25: return follows the outbound reversed)', () => {
  const waw = { fromIata: 'WAW', departTz: 'Europe/Warsaw' };
  const bkk = { toIata: 'BKK', arriveTz: 'Asia/Bangkok' };

  it('suggests the reversed route while the return airports are empty', () => {
    const draft = withOutbound(emptyDraft(), [{ ...emptySegment(), ...waw, ...bkk }]);
    expect(draft.return[0]).toEqual({
      ...emptySegment(),
      key: expect.any(String),
      fromIata: 'BKK',
      departTz: 'Asia/Bangkok',
      toIata: 'WAW',
      arriveTz: 'Europe/Warsaw',
    });
  });

  it('uses the first departure and the last arrival of a multi-segment outbound', () => {
    const outbound = [
      { ...emptySegment(), ...waw, toIata: 'DXB', arriveTz: 'Asia/Dubai' },
      { ...emptySegment(), fromIata: 'DXB', departTz: 'Asia/Dubai', ...bkk },
    ];
    const draft = withOutbound(emptyDraft(), outbound);
    expect([draft.return[0].fromIata, draft.return[0].toIata]).toEqual(['BKK', 'WAW']);
  });

  it('keeps following the outbound while the return still equals the previous suggestion', () => {
    const first = withOutbound(emptyDraft(), [{ ...emptySegment(), ...waw, ...bkk }]);
    const changed = withOutbound(first, [{ ...emptySegment(), ...waw, toIata: 'HKT', arriveTz: 'Asia/Bangkok' }]);
    expect([changed.return[0].fromIata, changed.return[0].toIata]).toEqual(['HKT', 'WAW']);
  });

  it('stops following once the user changed the return (open-jaw)', () => {
    const first = withOutbound(emptyDraft(), [{ ...emptySegment(), ...waw, ...bkk }]);
    const openJaw = { ...first, return: [{ ...first.return[0], fromIata: 'HKT' }] };
    const changed = withOutbound(openJaw, [{ ...emptySegment(), ...waw, toIata: 'KBV', arriveTz: 'Asia/Bangkok' }]);
    expect(changed.return[0].fromIata).toBe('HKT');
  });

  it('keeps return dates and leaves a multi-segment return alone', () => {
    const withDates = { ...emptyDraft(), return: [{ ...emptySegment(), departAt: '2026-11-15T09:00' }] };
    expect(withOutbound(withDates, [{ ...emptySegment(), ...waw, ...bkk }]).return[0].departAt).toBe('2026-11-15T09:00');
    const twoBack = { ...emptyDraft(), return: [emptySegment(), emptySegment()] };
    expect(withOutbound(twoBack, [{ ...emptySegment(), ...waw, ...bkk }]).return).toEqual(twoBack.return);
  });
});

describe('budget currency (D8, D34, D36)', () => {
  const to = (iata: string, tz: string) => ({ ...emptyDraft(), outbound: [{ ...emptySegment(), toIata: iata, arriveTz: tz }] });
  const bkk = to('BKK', 'Asia/Bangkok');
  const bcn = to('BCN', 'Europe/Madrid');

  it('offers the destination currency first, then PLN, EUR, USD without duplicates', () => {
    expect(budgetCurrencyOptions(bkk)).toEqual(['THB', 'PLN', 'EUR', 'USD']);
    expect(budgetCurrencyOptions(bcn)).toEqual(['EUR', 'PLN', 'USD']);
  });

  it('falls back to PLN, EUR, USD when there are no outbound segments', () => {
    const empty = { ...emptyDraft(), outbound: [] };
    expect(budgetCurrencyOptions(empty)).toEqual(['PLN', 'EUR', 'USD']);
    expect(budgetCurrency(empty)).toBe('PLN');
  });

  it("uses the destination's currency until the user picks one", () => {
    expect(budgetCurrency(bkk)).toBe('THB');
    expect(budgetCurrency({ ...bkk, budget: { ...emptyDraft().budget, currency: 'PLN' } })).toBe('PLN');
  });

  it('keeps a hand-picked PLN/EUR/USD when the destination changes', () => {
    expect(budgetCurrency({ ...bcn, budget: { ...emptyDraft().budget, currency: 'PLN' } })).toBe('PLN');
  });

  it("falls back to the new destination's currency when the pick is no longer offered", () => {
    expect(budgetCurrency({ ...bcn, budget: { ...emptyDraft().budget, currency: 'THB' } })).toBe('EUR');
  });
});

describe('toCreateTripInput', () => {
  it('turns the draft into the schema input: parsed amount, derived currency', () => {
    const draft = {
      ...withCompanionCount(emptyDraft(), 1),
      outbound: [{ ...emptySegment(), fromIata: 'WAW', departTz: 'Europe/Warsaw', toIata: 'BKK', arriveTz: 'Asia/Bangkok', departAt: '2026-11-02T22:00', arriveAt: '2026-11-03T14:00' }],
      friends: [{ displayName: 'Kasia', interests: ['beaches' as const] }],
      budget: { ...emptyDraft().budget, amountText: '2 500,50' },
    };
    const input = toCreateTripInput(draft, 'pl');
    expect(input.budget).toEqual({ mode: 'shared', currency: 'THB', organizerDailyMinor: 250050, friendDailyMinor: [250050] });
    expect(input.flights.companionCount).toBe(1);
    expect(input.friends).toEqual({ friends: [{ displayName: 'Kasia', interests: ['beaches'] }] });
    expect(input.flights.outbound[0]).toEqual(expect.objectContaining({ fromIata: 'WAW', toIata: 'BKK' }));
    expect(input.details).toEqual({ name: 'Warsaw → Bangkok', coverImageUri: DEFAULT_COVER });
  });

  it('sends the code of a linked friend and leaves the typed code text out', () => {
    const linked = withFoundFriend(emptyFriend(), '5ZMRX8', { username: 'ola_b', interests: ['museums'] });
    const draft = { ...emptyDraft(), companionCount: 2, friends: [linked, withCodeText(emptyFriend(), 'AB')] };
    expect(toCreateTripInput(draft, 'pl').friends).toEqual({
      friends: [
        { displayName: 'ola_b', interests: ['museums'], friendCode: '5ZMRX8' },
        { displayName: '', interests: [], friendCode: null },
      ],
    });
  });

  it('sends the typed name and the chosen cover', () => {
    const draft = { ...emptyDraft(), name: 'Tajlandia', coverImageUri: 'file:///cache/cover.jpg' as const };
    expect(toCreateTripInput(draft, 'pl').details).toEqual({ name: 'Tajlandia', coverImageUri: 'file:///cache/cover.jpg' });
  });

  it('always sends a cover: the default when none was chosen', () => {
    expect(toCreateTripInput(emptyDraft(), 'pl').details.coverImageUri).toBe(DEFAULT_COVER);
  });
});

describe('toCreateTripInput with an amount that does not parse', () => {
  it('uses 0, which the schema rejects', () => {
    const draft = { ...emptyDraft(), budget: { ...emptyDraft().budget, amountText: 'abc' } };
    expect(toCreateTripInput(draft, 'pl').budget.organizerDailyMinor).toBe(0);
  });
});

describe('toCreateTripInput with separate budgets', () => {
  const individual = {
    ...withCompanionCount(emptyDraft(), 2),
    budget: { mode: 'individual' as const, amountText: '100', friendAmountTexts: ['200', 'x'], currency: 'PLN' },
  };

  it('sends one amount per friend, in order, 0 for one that does not parse', () => {
    expect(toCreateTripInput(individual, 'pl').budget).toEqual({
      mode: 'individual',
      currency: 'PLN',
      organizerDailyMinor: 10000,
      friendDailyMinor: [20000, 0],
    });
  });

  it('in shared mode sends the organizer amount for every friend, whatever the friend fields hold', () => {
    const shared = { ...individual, budget: { ...individual.budget, mode: 'shared' as const } };
    expect(toCreateTripInput(shared, 'pl').budget.friendDailyMinor).toEqual([10000, 10000]);
  });
});

describe('ticket import drafts', () => {
  const tz = (iata: string) => ({ WAW: 'Europe/Warsaw', LIS: 'Europe/Lisbon' })[iata];
  const seg = (over: Partial<TicketSegment> = {}): TicketSegment => ({
    direction: 'outbound',
    fromIata: 'WAW',
    toIata: 'LIS',
    flightNumber: 'LO123',
    flightDate: '2026-12-01',
    departAt: '2026-12-01T08:00',
    arriveAt: '2026-12-01T11:00',
    ...over,
  });

  it('draftFromTicket replaces both directions, maps timezones and gives fresh keys', () => {
    const base = emptyDraft();
    const draft = draftFromTicket(base, [seg(), seg({ direction: 'return', fromIata: 'LIS', toIata: 'WAW' })], tz);
    expect(draft.outbound).toHaveLength(1);
    expect(draft.outbound[0]).toMatchObject({
      fromIata: 'WAW', toIata: 'LIS', departTz: 'Europe/Warsaw', arriveTz: 'Europe/Lisbon',
      departAt: '2026-12-01T08:00', arriveAt: '2026-12-01T11:00', flightNumber: 'LO123',
    });
    expect(draft.return[0]).toMatchObject({ fromIata: 'LIS', toIata: 'WAW' });
    expect(draft.outbound[0].key).not.toBe(base.outbound[0].key);
  });

  it('draftFromTicket turns null times into empty strings, keeps the day hint, drops a null flight number', () => {
    const draft = draftFromTicket(emptyDraft(), [seg({ departAt: null, arriveAt: null, flightNumber: null })], tz);
    expect(draft.outbound[0]).toMatchObject({ departAt: '', arriveAt: '', suggestedDate: '2026-12-01' });
    expect(draft.outbound[0].flightNumber).toBeUndefined();
  });

  it('draftFromTicket gives no day hint when flightDate is null and times are missing', () => {
    const draft = draftFromTicket(emptyDraft(), [seg({ departAt: null, arriveAt: null, flightDate: null })], tz);
    expect(draft.outbound[0].suggestedDate).toBeUndefined();
  });

  it('draftFromTicket keeps one empty card for a direction without segments and orders by input', () => {
    const draft = draftFromTicket(emptyDraft(), [seg(), seg({ fromIata: 'LIS', toIata: 'WAW' })], tz);
    expect(draft.outbound.map((s) => s.fromIata)).toEqual(['WAW', 'LIS']);
    expect(draft.return).toHaveLength(1);
    expect(draft.return[0].fromIata).toBe('');
  });

  it('isFlightsDraftEmpty is true for a fresh draft and false after any input', () => {
    expect(isFlightsDraftEmpty(emptyDraft())).toBe(true);
    const typed = emptyDraft();
    typed.return[0].flightNumber = 'LO1';
    expect(isFlightsDraftEmpty(typed)).toBe(false);
    expect(isFlightsDraftEmpty(draftFromTicket(emptyDraft(), [seg()], tz))).toBe(false);
  });

  const pass: BoardingPass = {
    legs: [
      { fromIata: 'WAW', toIata: 'LIS', flightNumber: 'LO123', flightDate: '2026-12-01' },
      { fromIata: 'LIS', toIata: 'FAO', flightNumber: 'TP456', flightDate: '2026-12-01' },
    ],
  };

  it('withBoardingPass replaces a lone empty segment, with empty times, a day hint and the flight number', () => {
    const draft = withBoardingPass(emptyDraft(), pass, 'outbound', tz);
    expect(draft.outbound).toHaveLength(2);
    expect(draft.outbound[0]).toMatchObject({
      fromIata: 'WAW', departTz: 'Europe/Warsaw', departAt: '', arriveAt: '', flightNumber: 'LO123', suggestedDate: '2026-12-01',
    });
    expect(draft.return).toHaveLength(1);
    expect(draft.return[0].fromIata).toBe('');
  });

  it('withBoardingPass appends to a filled direction and targets the given direction', () => {
    const base = draftFromTicket(emptyDraft(), [seg()], tz);
    const draft = withBoardingPass(base, pass, 'return', tz);
    expect(draft.outbound).toHaveLength(1);
    expect(draft.return).toHaveLength(2);
    const appended = withBoardingPass(base, pass, 'outbound', tz);
    expect(appended.outbound).toHaveLength(3);
    expect(appended.outbound[0].key).toBe(base.outbound[0].key);
  });
});
