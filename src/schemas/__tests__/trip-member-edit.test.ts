import {
  AddTripMemberInputSchema,
  FriendsStepInputSchema,
  RemoveTripMemberInputSchema,
  TripFriendInputSchema,
  TripMemberSchema,
  UpdateTripMemberInputSchema,
} from '@/schemas';

const ID = '7b0f3c52-1a2b-4c3d-8e9f-0a1b2c3d4e5f';
const TRIP = '3f2a1b0c-9d8e-4f7a-8b6c-5d4e3f2a1b0c';
const CODE = 'ABC234';

const byName = { displayName: '  Ola  ', interests: ['beaches'] };
const add = (friend: object, dailyBudgetMinor = 10000) => ({ id: ID, tripId: TRIP, friend, dailyBudgetMinor });

describe('TripFriendInputSchema', () => {
  it('accepts a friend added by name, trimmed, with friendCode defaulting to null', () => {
    expect(TripFriendInputSchema.parse(byName)).toEqual({ displayName: 'Ola', interests: ['beaches'], friendCode: null });
  });

  it.each([
    ['absent', { displayName: 'Ola', interests: [] }],
    ['null', { displayName: 'Ola', interests: [], friendCode: null }],
  ])('rejects a friend without a code (%s) and without interests', (_label, friend) => {
    const result = TripFriendInputSchema.safeParse(friend);
    expect(result.success).toBe(false);
    expect(result.error?.issues).toEqual([
      expect.objectContaining({ path: ['interests'], message: 'validation.interestsRequired' }),
    ]);
  });

  it('reports a blank name and missing interests together', () => {
    const result = TripFriendInputSchema.safeParse({ displayName: '  ', interests: [] });
    expect(result.error?.issues).toEqual([
      expect.objectContaining({ path: ['displayName'], message: 'validation.nameRequired' }),
      expect.objectContaining({ path: ['interests'], message: 'validation.interestsRequired' }),
    ]);
  });

  it('accepts a friend with a code and no interests (they come from their account)', () => {
    expect(TripFriendInputSchema.parse({ displayName: 'kacper_b', interests: [], friendCode: CODE }).friendCode).toBe(CODE);
  });

  it.each([
    ['blank name', { ...byName, displayName: '   ' }, 'validation.nameRequired'],
    ['41-character name', { ...byName, displayName: 'a'.repeat(41) }, 'validation.nameTooLong'],
  ])('rejects a %s', (_label, friend, message) => {
    const result = TripFriendInputSchema.safeParse(friend);
    expect(result.error?.issues).toEqual([expect.objectContaining({ path: ['displayName'], message })]);
  });

  it.each([
    ['bad friend code', { ...byName, friendCode: 'abc' }],
    ['unknown interest', { ...byName, interests: ['skydiving'] }],
  ])('rejects a %s', (_label, friend) => {
    expect(TripFriendInputSchema.safeParse(friend).success).toBe(false);
  });
});

describe('AddTripMemberInputSchema', () => {
  it('accepts a friend added by name', () => {
    expect(AddTripMemberInputSchema.parse(add(byName))).toEqual({
      id: ID,
      tripId: TRIP,
      friend: { displayName: 'Ola', interests: ['beaches'], friendCode: null },
      dailyBudgetMinor: 10000,
    });
  });

  it('accepts a friend added by code without interests', () => {
    expect(AddTripMemberInputSchema.safeParse(add({ displayName: 'kacper_b', interests: [], friendCode: CODE })).success).toBe(
      true,
    );
  });

  it('rejects a friend by name without interests at friend.interests', () => {
    const result = AddTripMemberInputSchema.safeParse(add({ displayName: 'Ola', interests: [] }));
    expect(result.error?.issues).toEqual([
      expect.objectContaining({ path: ['friend', 'interests'], message: 'validation.interestsRequired' }),
    ]);
  });

  it.each([0, -100, 12.5])('rejects a daily budget of %p', (budget) => {
    const result = AddTripMemberInputSchema.safeParse(add(byName, budget));
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path).toEqual(['dailyBudgetMinor']);
  });

  it.each([
    ['id', { id: 'nope' }],
    ['tripId', { tripId: 'nope' }],
  ])('rejects a bad %s', (key, override) => {
    const result = AddTripMemberInputSchema.safeParse({ ...add(byName), ...override });
    expect(result.error?.issues[0].path).toEqual([key]);
  });
});

describe('UpdateTripMemberInputSchema', () => {
  const base = { id: ID, tripId: TRIP };

  it.each([
    ['only a name', { displayName: ' Ola ' }, { ...base, displayName: 'Ola' }],
    ['only interests', { interests: ['beaches'] }, { ...base, interests: ['beaches'] }],
    ['both', { displayName: 'Ola', interests: ['beaches'] }, { ...base, displayName: 'Ola', interests: ['beaches'] }],
  ])('accepts %s', (_label, change, expected) => {
    expect(UpdateTripMemberInputSchema.parse({ ...base, ...change })).toEqual(expected);
  });

  it('rejects an update that changes nothing', () => {
    expect(UpdateTripMemberInputSchema.safeParse(base).success).toBe(false);
  });

  it('rejects an empty interest list', () => {
    const result = UpdateTripMemberInputSchema.safeParse({ ...base, interests: [] });
    expect(result.error?.issues).toEqual([
      expect.objectContaining({ path: ['interests'], message: 'validation.interestsRequired' }),
    ]);
  });

  it.each([
    ['blank name', { displayName: '  ' }],
    ['bad id', { id: 'nope', displayName: 'Ola' }],
  ])('rejects a %s', (_label, change) => {
    expect(UpdateTripMemberInputSchema.safeParse({ ...base, ...change }).success).toBe(false);
  });
});

describe('RemoveTripMemberInputSchema', () => {
  it('accepts ids', () => {
    expect(RemoveTripMemberInputSchema.parse({ id: ID, tripId: TRIP })).toEqual({ id: ID, tripId: TRIP });
  });

  it.each([
    { id: 'nope', tripId: TRIP },
    { id: ID, tripId: 'nope' },
    { id: ID },
  ])('rejects %p', (input) => {
    expect(RemoveTripMemberInputSchema.safeParse(input).success).toBe(false);
  });
});

describe('unchanged schemas', () => {
  it('TripMemberSchema still loads a stored member with no interests', () => {
    const member = { id: ID, tripId: TRIP, userId: null, displayName: 'Ola', role: 'viewer', interests: [], dailyBudgetMinor: 10000 };
    expect(TripMemberSchema.safeParse(member).success).toBe(true);
  });

  it('FriendsStepInputSchema now holds the interests rule too (step 6): the wizard and an existing trip agree', () => {
    expect(FriendsStepInputSchema.safeParse({ friends: [{ displayName: 'Ola', interests: [] }] }).success).toBe(false);
    expect(FriendsStepInputSchema.safeParse({ friends: [{ displayName: 'Ola', interests: ['beaches'] }] }).success).toBe(true);
    expect(FriendsStepInputSchema.safeParse({ friends: [{ displayName: 'kacper_b', interests: [], friendCode: CODE }] }).success).toBe(true);
  });

  it('TripFriendInputSchema and the wizard friend reject and accept the same input', () => {
    const cases = [
      { displayName: 'Ola', interests: [] },
      { displayName: 'Ola', interests: ['beaches'] },
      { displayName: 'kacper_b', interests: [], friendCode: CODE },
      { displayName: ' ', interests: ['beaches'] },
    ];
    for (const input of cases) {
      expect(TripFriendInputSchema.safeParse(input).success).toBe(FriendsStepInputSchema.safeParse({ friends: [input] }).success);
    }
  });
});
