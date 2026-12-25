import {
  MAX_TOWN_SUGGESTIONS,
  TOWN_SEARCHES_PER_DAY,
  TownSearchErrorSchema,
  TownSearchRequestSchema,
  TownSearchResponseSchema,
  TownSuggestionSchema,
} from '../town';

const request = { tripId: '11111111-1111-4111-8111-111111111111', query: 'Sintra', locale: 'pl' };
const town = { placeId: 'ChIJ-town', name: 'Sintra', region: 'Lisbon, Portugal' };

describe('TownSearchRequestSchema', () => {
  it('accepts a valid request and trims the query', () => {
    expect(TownSearchRequestSchema.parse(request)).toEqual(request);
    expect(TownSearchRequestSchema.parse({ ...request, query: '  Sintra  ' }).query).toBe('Sintra');
  });

  it.each([
    { query: 'ab' },
    { query: '      ' },
    { query: 'x'.repeat(61) },
    { tripId: 'not-a-uuid' },
    { locale: 'xx' },
  ])('rejects %j', (patch) => {
    expect(TownSearchRequestSchema.safeParse({ ...request, ...patch }).success).toBe(false);
  });

  it('accepts 60 characters', () => {
    expect(TownSearchRequestSchema.safeParse({ ...request, query: 'x'.repeat(60) }).success).toBe(true);
  });
});

describe('TownSuggestionSchema', () => {
  it('accepts a town with or without a region', () => {
    expect(TownSuggestionSchema.parse(town)).toEqual(town);
    expect(TownSuggestionSchema.safeParse({ ...town, region: null }).success).toBe(true);
  });

  it.each([{ name: '' }, { placeId: '' }, { placeId: 'x'.repeat(301) }])('rejects %j', (patch) => {
    expect(TownSuggestionSchema.safeParse({ ...town, ...patch }).success).toBe(false);
  });
});

describe('TownSearchResponseSchema', () => {
  const towns = (n: number) => Array.from({ length: n }, (_, i) => ({ ...town, placeId: `town-${i}` }));

  it('takes 0 to 5 towns', () => {
    expect(MAX_TOWN_SUGGESTIONS).toBe(5);
    expect(TownSearchResponseSchema.safeParse({ towns: [] }).success).toBe(true);
    expect(TownSearchResponseSchema.safeParse({ towns: towns(5) }).success).toBe(true);
    expect(TownSearchResponseSchema.safeParse({ towns: towns(6) }).success).toBe(false);
  });
});

describe('TownSearchErrorSchema', () => {
  it.each(['invalid_input', 'unauthorized', 'forbidden', 'pro_required', 'limit_reached', 'upstream_failed'])(
    'accepts %s',
    (error) => {
      expect(TownSearchErrorSchema.safeParse({ error }).success).toBe(true);
    },
  );

  it('rejects an unknown code', () => {
    expect(TownSearchErrorSchema.safeParse({ error: 'boom' }).success).toBe(false);
  });
});

describe('town search limits', () => {
  it('allows 100 searches per user per day', () => {
    expect(TOWN_SEARCHES_PER_DAY).toBe(100);
  });
});
