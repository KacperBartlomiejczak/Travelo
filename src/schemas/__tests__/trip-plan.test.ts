import { z } from 'zod';
import { GeneratedReplanSchema } from '../day-replan';
import {
  CityPickSchema,
  GenerateTripPlanRequestSchema,
  GenerateTripPlanResponseSchema,
  GeneratedPlanSchema,
  StoredLayoverSchema,
  MAX_EXTRA_CITIES,
  MAX_PLACES_CALLS_PER_PLAN,
  MAX_PLAN_CANDIDATES,
  MAX_PICKED_CITIES,
  MAX_PLAN_CITIES,
  StoredPlanDaySchema,
  PlaceDetailsRequestSchema,
  PlaceDetailsResponseSchema,
  PlaceDetailsSchema,
  PlanCitySchema,
  PlanPersonIdSchema,
  PlanPersonSchema,
  PlanTripSchema,
  PlanScopeSchema,
  PlanSlotSchema,
  PlaceCategorySchema,
  StoredPlanItemSchema,
  PlanMatchSchema,
  TripPlanErrorSchema,
  TripPlanSchema,
  MAX_TOOL_RESULTS,
  SearchPlacesArgsSchema,
  SearchPlacesResultSchema,
  searchPlacesParametersJsonSchema,
  planResponseJsonSchema,
  MAX_REQUIRED_PLACES,
  MAX_PLAN_TOWNS,
  PlanSettingsSchema,
} from '../trip-plan';

const tripId = '11111111-1111-4111-8111-111111111111';
const memberId = '22222222-2222-4222-8222-222222222222';
const request = { tripId, scope: { kind: 'city_only' }, extraCities: ['BCN'], preferences: ['more_food'], locale: 'pl' };
const item = { placeId: 'abc', slot: 'morning', reason: 'Nice', forPeople: ['P1'] };
const place = { placeId: 'abc', name: 'Park', address: null, googleMapsUri: 'https://maps.google.com/?cid=1' };
const plan = {
  tripId,
  days: [{ date: '2026-11-02', cityIata: 'BCN', items: [{ ...item, forPeople: ['owner', memberId] }] }],
  model: 'gemini',
  createdAt: '2026-11-02T10:15:00+01:00',
};

describe('PlanScopeSchema', () => {
  it('accepts city_only and allowed radii', () => {
    expect(PlanScopeSchema.safeParse({ kind: 'city_only' }).success).toBe(true);
    expect(PlanScopeSchema.safeParse({ kind: 'nearby', radiusKm: 300 }).success).toBe(true);
  });
  it('rejects radius 150 and a missing radius', () => {
    expect(PlanScopeSchema.safeParse({ kind: 'nearby', radiusKm: 150 }).success).toBe(false);
    expect(PlanScopeSchema.safeParse({ kind: 'nearby' }).success).toBe(false);
  });
});

describe('GenerateTripPlanRequestSchema', () => {
  const parse = (patch: object) => GenerateTripPlanRequestSchema.safeParse({ ...request, ...patch }).success;
  it('accepts a valid request', () => {
    expect(parse({})).toBe(true);
    expect(parse({ extraCities: [], preferences: [] })).toBe(true);
  });
  it.each([['Barcelona'], ['bcn'], ['BCNA']])('rejects extraCities entry %s', (city) => {
    expect(parse({ extraCities: [city] })).toBe(false);
  });
  it('rejects more than 2 extraCities and duplicates', () => {
    expect(parse({ extraCities: ['BCN', 'MAD', 'VLC'] })).toBe(false);
    expect(parse({ extraCities: ['BCN', 'BCN'] })).toBe(false);
  });
  it('rejects both pace chips, unknown chips and duplicate chips', () => {
    expect(parse({ preferences: ['pace_relaxed', 'pace_intense'] })).toBe(false);
    expect(parse({ preferences: ['pace_relaxed', 'more_food'] })).toBe(true);
    expect(parse({ preferences: ['party_hard'] })).toBe(false);
    expect(parse({ preferences: ['more_food', 'more_food'] })).toBe(false);
  });
  it('rejects a bad tripId and locale', () => {
    expect(parse({ tripId: 'x' })).toBe(false);
    expect(parse({ locale: 'de' })).toBe(false);
  });
});

describe('enums and ids', () => {
  it('validates slots and categories', () => {
    expect(PlanSlotSchema.safeParse('evening').success).toBe(true);
    expect(PlanSlotSchema.safeParse('night').success).toBe(false);
    expect(PlaceCategorySchema.safeParse('museum').success).toBe(true);
    expect(PlaceCategorySchema.safeParse('shop').success).toBe(false);
  });
  it('validates person ids', () => {
    expect(PlanPersonIdSchema.safeParse('P12').success).toBe(true);
    expect(PlanPersonIdSchema.safeParse('P100').success).toBe(false);
    expect(PlanPersonIdSchema.safeParse('P0').success).toBe(false);
    expect(PlanPersonIdSchema.safeParse('P01').success).toBe(false);
    expect(PlanPersonIdSchema.safeParse('P99').success).toBe(true);
    expect(PlanPersonIdSchema.safeParse('owner').success).toBe(false);
  });
});

describe('GeneratedPlanSchema', () => {
  const day = { date: '2026-11-02', cityId: 'BCN', items: [item] };
  it('accepts a valid plan', () => {
    expect(GeneratedPlanSchema.safeParse({ days: [day] }).success).toBe(true);
  });
  it('rejects no days, 7 items, a long reason and empty forPeople', () => {
    expect(GeneratedPlanSchema.safeParse({ days: [] }).success).toBe(false);
    expect(GeneratedPlanSchema.safeParse({ days: [{ ...day, items: Array(7).fill(item) }] }).success).toBe(false);
    expect(GeneratedPlanSchema.safeParse({ days: [{ ...day, items: [{ ...item, reason: 'x'.repeat(201) }] }] }).success).toBe(false);
    expect(GeneratedPlanSchema.safeParse({ days: [{ ...day, items: [{ ...item, forPeople: [] }] }] }).success).toBe(false);
  });
  it('rejects an invalid slot, an invalid cityId and a non-P person id', () => {
    expect(GeneratedPlanSchema.safeParse({ days: [{ ...day, items: [{ ...item, slot: 'night' }] }] }).success).toBe(false);
    expect(GeneratedPlanSchema.safeParse({ days: [{ ...day, cityId: '' }] }).success).toBe(false);
    expect(GeneratedPlanSchema.safeParse({ days: [{ ...day, items: [{ ...item, forPeople: ['owner'] }] }] }).success).toBe(false);
  });
  it('accepts cityId as an IATA code and as a place id', () => {
    expect(GeneratedPlanSchema.safeParse({ days: [{ ...day, cityId: 'ChIJ-abc_123' }] }).success).toBe(true);
    expect(GeneratedPlanSchema.safeParse({ days: [{ ...day, cityId: 'x'.repeat(301) }] }).success).toBe(false);
  });
  it('accepts a 200-char reason', () => {
    expect(GeneratedPlanSchema.safeParse({ days: [{ ...day, items: [{ ...item, reason: 'x'.repeat(200) }] }] }).success).toBe(true);
  });
});

describe('stored plan', () => {
  it('accepts owner and uuid people, rejects P1', () => {
    expect(TripPlanSchema.safeParse(plan).success).toBe(true);
    expect(StoredPlanItemSchema.safeParse({ ...item, forPeople: ['P1'] }).success).toBe(false);
    expect(StoredPlanItemSchema.safeParse({ ...item, forPeople: [] }).success).toBe(false);
    expect(StoredPlanItemSchema.safeParse({ ...item, forPeople: ['member-1'] }).success).toBe(false);
  });
  it('rejects empty days, empty model and a createdAt without offset', () => {
    expect(TripPlanSchema.safeParse({ ...plan, days: [] }).success).toBe(false);
    expect(TripPlanSchema.safeParse({ ...plan, model: '' }).success).toBe(false);
    expect(TripPlanSchema.safeParse({ ...plan, createdAt: '2026-11-02T10:15:00' }).success).toBe(false);
  });
  it('a layover block requires an outbound or return direction', () => {
    const block = { airportIata: 'PEK', start: '2026-11-30T23:00:00.000Z', end: '2026-12-01T07:00:00.000Z', items: [{ placeId: 'abc', reason: 'Nice', forPeople: ['owner'] }] };
    expect(StoredLayoverSchema.safeParse(block).success).toBe(false);
    expect(StoredLayoverSchema.parse({ ...block, direction: 'outbound' }).direction).toBe('outbound');
    expect(StoredLayoverSchema.parse({ ...block, direction: 'return' }).direction).toBe('return');
    expect(StoredLayoverSchema.safeParse({ ...block, direction: 'inbound' }).success).toBe(false);
  });
});

describe('StoredPlanDaySchema', () => {
  const base = { date: '2026-11-02', items: [{ ...item, forPeople: ['owner'] }] };
  const ok = (v: object) => StoredPlanDaySchema.safeParse(v).success;
  it('accepts an old day with cityIata and a new day with cityPlaceId', () => {
    expect(ok({ ...base, cityIata: 'BCN' })).toBe(true);
    expect(ok({ ...base, cityPlaceId: 'ChIJ-abc' })).toBe(true);
  });
  it('still strips unknown keys', () => {
    expect(StoredPlanDaySchema.parse({ ...base, cityIata: 'BCN', extra: 1 })).not.toHaveProperty('extra');
  });
  it('rejects both, neither, a lowercase IATA and an empty place id', () => {
    expect(ok({ ...base, cityIata: 'BCN', cityPlaceId: 'ChIJ-abc' })).toBe(false);
    expect(ok(base)).toBe(false);
    expect(ok({ ...base, cityIata: 'cgk' })).toBe(false);
    expect(ok({ ...base, cityPlaceId: '' })).toBe(false);
  });
  it('accepts a plan with mixed days', () => {
    const days = [{ ...base, cityIata: 'BCN' }, { ...base, cityPlaceId: 'ChIJ-abc' }];
    expect(TripPlanSchema.safeParse({ ...plan, days }).success).toBe(true);
  });
});

describe('plan limits', () => {
  it('has the agreed constants', () => {
    expect(MAX_PLAN_CITIES).toBe(6);
    expect(MAX_EXTRA_CITIES).toBe(2);
    expect(MAX_PLACES_CALLS_PER_PLAN).toBe(33);
    expect(MAX_PLAN_CANDIDATES).toBe(200);
  });
});

describe('CityPickSchema', () => {
  const ids = (n: number) => Array.from({ length: n }, (_, i) => `C${i + 1}`);

  it('has the agreed constant', () => {
    expect(MAX_PICKED_CITIES).toBe(10);
  });

  it('accepts up to MAX_PICKED_CITIES ids, including none', () => {
    expect(CityPickSchema.safeParse({ cityIds: [] }).success).toBe(true);
    expect(CityPickSchema.safeParse({ cityIds: ids(10) }).success).toBe(true);
  });

  it('rejects too many ids, empty or overlong ids and a missing field', () => {
    expect(CityPickSchema.safeParse({ cityIds: ids(11) }).success).toBe(false);
    expect(CityPickSchema.safeParse({ cityIds: [''] }).success).toBe(false);
    expect(CityPickSchema.safeParse({ cityIds: ['x'.repeat(301)] }).success).toBe(false);
    expect(CityPickSchema.safeParse({}).success).toBe(false);
  });
});

describe('place details', () => {
  const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
  it('accepts 40 placeIds and rejects 41, none, and duplicates', () => {
    expect(PlaceDetailsRequestSchema.safeParse({ placeIds: ids(40), locale: 'en' }).success).toBe(true);
    expect(PlaceDetailsRequestSchema.safeParse({ placeIds: ids(41), locale: 'en' }).success).toBe(false);
    expect(PlaceDetailsRequestSchema.safeParse({ placeIds: [], locale: 'en' }).success).toBe(false);
    expect(PlaceDetailsRequestSchema.safeParse({ placeIds: ['a', 'a'], locale: 'en' }).success).toBe(false);
  });
  it('validates responses', () => {
    expect(PlaceDetailsResponseSchema.safeParse({ places: [place] }).success).toBe(true);
    expect(PlaceDetailsResponseSchema.safeParse({ places: [{ ...place, googleMapsUri: 'nope' }] }).success).toBe(false);
    expect(GenerateTripPlanResponseSchema.safeParse({ plan, places: [place], remainingToday: 2 }).success).toBe(true);
    expect(GenerateTripPlanResponseSchema.safeParse({ plan, places: [place], remainingToday: -1 }).success).toBe(false);
  });
  it.each(['https://www.example.com/tickets', 'http://example.com/', null])('keeps websiteUri %p', (websiteUri) => {
    expect(PlaceDetailsSchema.parse({ ...place, websiteUri }).websiteUri).toBe(websiteUri);
  });
  it('parses a missing websiteUri to null (older deployed function)', () => {
    expect(place).not.toHaveProperty('websiteUri');
    expect(PlaceDetailsSchema.parse(place)).toEqual({ ...place, websiteUri: null, location: null });
  });
  it.each([{ latitude: 38.7, longitude: -9.1 }, null])('keeps location %p', (location) => {
    expect(PlaceDetailsSchema.parse({ ...place, location }).location).toEqual(location);
  });
  it('parses a missing location to null (older deployed function)', () => {
    expect(place).not.toHaveProperty('location');
    expect(PlaceDetailsSchema.parse(place).location).toBeNull();
  });
  it.each([{ latitude: 90.1, longitude: 0 }, { latitude: 0, longitude: 180.1 }, { latitude: 0 }])('rejects location %p', (location) => {
    expect(PlaceDetailsSchema.safeParse({ ...place, location }).success).toBe(false);
  });
  it.each(['javascript:alert(1)', 'ftp://example.com', 'https:example.com', 'nope', '', 1])('rejects websiteUri %p', (websiteUri) => {
    expect(PlaceDetailsSchema.safeParse({ ...place, websiteUri }).success).toBe(false);
  });
});

describe('TripPlanErrorSchema', () => {
  it('accepts known codes only', () => {
    expect(TripPlanErrorSchema.safeParse({ error: 'no_places' }).success).toBe(true);
    expect(TripPlanErrorSchema.safeParse({ error: 'boom' }).success).toBe(false);
  });
});

describe('PlanCitySchema', () => {
  const city = { kind: 'airport', cityId: 'BCN', name: 'Barcelona', distanceKm: 0, latitude: 41.3, longitude: 2.08 };
  it('accepts a candidate city', () => expect(PlanCitySchema.safeParse(city).success).toBe(true));
  it('accepts a place city', () =>
    expect(PlanCitySchema.safeParse({ ...city, kind: 'place', cityId: 'ChIJ-abc' }).success).toBe(true));
  it.each([{ ...city, cityId: 'ChIJ-abc' }, { ...city, kind: 'town' }, { ...city, kind: undefined }, { ...city, cityId: 'bcn' }, { ...city, name: undefined }, { ...city, distanceKm: '5' }])(
    'rejects %p',
    (value) => expect(PlanCitySchema.safeParse(value).success).toBe(false),
  );
});

describe('PlanPersonSchema', () => {
  it('accepts a person', () =>
    expect(PlanPersonSchema.safeParse({ personId: 'P2', interests: ['street_food'] }).success).toBe(true));
  it.each([{ personId: 'X1', interests: [] }, { personId: 'P1' }, { personId: 'P1', interests: ['nope'] }])(
    'rejects %p',
    (value) => expect(PlanPersonSchema.safeParse(value).success).toBe(false),
  );
});

describe('PlanTripSchema', () => {
  const segment = {
    direction: 'outbound',
    order: 0,
    fromIata: 'WAW',
    toIata: 'BCN',
    departAt: '2026-11-02T08:00:00+01:00',
    departTz: 'Europe/Warsaw',
    arriveAt: '2026-11-02T10:30:00+01:00',
    arriveTz: 'Europe/Madrid',
  };
  const trip = {
    ownerId: tripId,
    destination: 'BCN',
    startDate: '2026-11-02',
    endDate: '2026-11-05',
    ownerInterests: ['street_food'],
    members: [{ id: memberId, interests: ['museums'] }],
    segments: [segment],
  };
  it('accepts a trip as loaded by the Edge Function', () => expect(PlanTripSchema.safeParse(trip).success).toBe(true));
  it.each([
    { ...trip, segments: [{ ...segment, fromIata: 'waw' }] },
    { ...trip, segments: [{ ...segment, direction: 'sideways' }] },
    { ...trip, members: undefined },
  ])('rejects %p', (value) => expect(PlanTripSchema.safeParse(value).success).toBe(false));
});

describe('SearchPlacesArgsSchema', () => {
  const valid = { cityId: 'c1', interest: 'museums', query: '  art museum  ', forPersonIds: ['P1', 'P2'] };
  it('parses a valid object and trims query', () => {
    const r = SearchPlacesArgsSchema.parse(valid);
    expect(r.query).toBe('art museum');
  });
  it('rejects query shorter than 2 or longer than 80', () => {
    expect(SearchPlacesArgsSchema.safeParse({ ...valid, query: ' a ' }).success).toBe(false);
    expect(SearchPlacesArgsSchema.safeParse({ ...valid, query: 'a'.repeat(81) }).success).toBe(false);
  });
  it('rejects unknown interest', () => {
    expect(SearchPlacesArgsSchema.safeParse({ ...valid, interest: 'nope' }).success).toBe(false);
  });
  it('rejects non-P person ids and more than 20 ids', () => {
    expect(SearchPlacesArgsSchema.safeParse({ ...valid, forPersonIds: ['X1'] }).success).toBe(false);
    const many = Array.from({ length: 21 }, (_, i) => `P${i + 1}`);
    expect(SearchPlacesArgsSchema.safeParse({ ...valid, forPersonIds: many }).success).toBe(false);
  });
});

describe('SearchPlacesResultSchema', () => {
  const place = { placeId: 'p', name: 'n' };
  it('rejects more than MAX_TOOL_RESULTS places', () => {
    const places = Array.from({ length: MAX_TOOL_RESULTS + 1 }, () => place);
    expect(SearchPlacesResultSchema.safeParse({ places }).success).toBe(false);
  });
  it.each(['bad_args', 'places_failed', 'limit_reached'])('accepts error %s', (error) => {
    expect(SearchPlacesResultSchema.safeParse({ places: [], error }).success).toBe(true);
  });
  it('rejects unknown error', () => {
    expect(SearchPlacesResultSchema.safeParse({ places: [], error: 'boom' }).success).toBe(false);
  });
});

describe('searchPlacesParametersJsonSchema', () => {
  type Js = { $schema?: string; required: string[]; properties: { cityId: { type: string; enum: string[] } } };
  it('narrows cityId to an enum, drops $schema, requires cityId and query', () => {
    const s = searchPlacesParametersJsonSchema(['a', 'b']) as Js;
    expect(s.properties.cityId).toEqual({ type: 'string', enum: ['a', 'b'] });
    expect(s.$schema).toBeUndefined();
    expect(s.required).toEqual(expect.arrayContaining(['cityId', 'query']));
  });
  it('does not leak ids between calls', () => {
    const a = searchPlacesParametersJsonSchema(['a']) as Js;
    const b = searchPlacesParametersJsonSchema(['b']) as Js;
    expect(a.properties.cityId.enum).toEqual(['a']);
    expect(b.properties.cityId.enum).toEqual(['b']);
  });
});

describe('planResponseJsonSchema', () => {
  type Js = {
    $schema?: string;
    properties: { days: { minItems: number; items: { required: string[]; properties: { cityId: unknown; items: unknown } } } };
  };
  it('narrows days[].cityId to the given cities and keeps the rest of the Zod-derived schema', () => {
    const s = planResponseJsonSchema(['CGK', 'place-1']) as Js;
    const { $schema: _m, ...base } = z.toJSONSchema(GeneratedPlanSchema) as unknown as Js; // test-only view of the JSON
    expect(s.$schema).toBeUndefined();
    expect(s.properties.days.items.properties.cityId).toEqual({ type: 'string', enum: ['CGK', 'place-1'] });
    expect(s.properties.days.items.properties.items).toEqual(base.properties.days.items.properties.items);
    expect(s.properties.days.items.required).toEqual(expect.arrayContaining(['date', 'cityId', 'items']));
    expect(s.properties.days.minItems).toBe(1);
  });
  it('returns a separate object per call', () => {
    const a = planResponseJsonSchema(['a']) as Js;
    const b = planResponseJsonSchema(['b']) as Js;
    expect(a).not.toBe(b);
    expect(a.properties.days.items.properties.cityId).toEqual({ type: 'string', enum: ['a'] });
    expect(b.properties.days.items.properties.cityId).toEqual({ type: 'string', enum: ['b'] });
  });
});

describe('layover blocks', () => {
  const generated = (layovers: unknown) =>
    GeneratedPlanSchema.safeParse({ days: [{ date: '2026-12-01', cityId: 'CGK', items: [] }], layovers }).success;
  const item = { placeId: 'x', reason: 'r', forPeople: ['P1'] };

  it('model output: optional, L1 or L2, at most 2 blocks of at most 3 items', () => {
    expect(generated(undefined)).toBe(true);
    expect(generated([{ layoverId: 'L1', items: [item, item, item] }, { layoverId: 'L2', items: [] }])).toBe(true);
    expect(generated([{ layoverId: 'L3', items: [] }])).toBe(false);
    expect(generated([{ layoverId: 'L1', items: [item, item, item, item] }])).toBe(false);
    expect(generated(Array(3).fill({ layoverId: 'L1', items: [] }))).toBe(false);
    expect(generated([{ layoverId: 'L1', items: [{ ...item, reason: 'x'.repeat(201) }] }])).toBe(false);
    expect(generated([{ layoverId: 'L1', items: [{ ...item, forPeople: [] }] }])).toBe(false);
  });

  const stored = { placeId: 'x', reason: 'r', forPeople: ['owner'] };
  const block = { airportIata: 'PEK', start: '2026-12-01T00:00:00Z', end: '2026-12-01T08:00:00Z', items: [stored], direction: 'outbound' as const };

  it.each([{ cityIata: 'CGK' }, { cityPlaceId: 'ChIJ-city' }])('stored day %j: old rows parse unchanged, blocks are kept', (city) => {
    const day = { date: '2026-12-01', items: [], ...city };
    const ok = (layovers: unknown) => StoredPlanDaySchema.safeParse({ ...day, layovers }).success;
    expect(StoredPlanDaySchema.parse(day)).toEqual(day);
    expect(StoredPlanDaySchema.parse(day)).not.toHaveProperty('layovers');
    expect(StoredPlanDaySchema.parse({ ...day, layovers: [block, block] })).toEqual({ ...day, layovers: [block, block] });
    expect(ok([block, block, block])).toBe(false);
    expect(ok([{ ...block, items: [] }])).toBe(false);
    expect(ok([{ ...block, items: Array(4).fill(stored) }])).toBe(false);
    expect(ok([{ ...block, start: '2026-12-01T00:00' }])).toBe(false);
  });
});

describe('plan match', () => {
  const stored = { ...item, forPeople: ['owner'] };
  const match = { group: 'food', count: 3, total: 4 };

  it('PlanMatchSchema takes 1 <= count <= total', () => {
    expect(PlanMatchSchema.safeParse(match).success).toBe(true);
    expect(PlanMatchSchema.safeParse({ ...match, count: 4 }).success).toBe(true);
    expect(PlanMatchSchema.safeParse({ ...match, count: 5 }).success).toBe(false);
    expect(PlanMatchSchema.safeParse({ ...match, count: 0 }).success).toBe(false);
  });

  it('a stored item keeps match; an old one gets no match key', () => {
    expect(StoredPlanItemSchema.parse({ ...stored, match })).toStrictEqual({ ...stored, match });
    expect(StoredPlanItemSchema.parse(stored)).toStrictEqual(stored);
  });

  it.each([{ ...match, group: 'newer_group' }, { ...match, count: 9 }, 'junk', null])(
    'a malformed match %j drops only the match',
    (bad) => {
      const days = [{ date: '2026-11-02', cityIata: 'BCN', items: [{ ...stored, match: bad }] }];
      const parsed = TripPlanSchema.parse({ ...plan, days });
      expect(parsed.days[0]!.items[0]).toEqual(stored);
      expect(parsed.days[0]!.items[0]!.match).toBeUndefined();
    },
  );

  it('the model schemas have no match', () => {
    expect(JSON.stringify(planResponseJsonSchema(['BCN']))).not.toContain('"match"');
    expect(JSON.stringify(z.toJSONSchema(GeneratedReplanSchema))).not.toContain('"match"');
  });
});

describe('requiredPlaceIds (places from Discover)', () => {
  const ids = (n: number) => Array.from({ length: n }, (_, i) => `place-${i}`);
  const parse = (requiredPlaceIds: unknown) => GenerateTripPlanRequestSchema.safeParse({ ...request, requiredPlaceIds });

  it('defaults to none, so requests from older apps stay valid', () => {
    expect(GenerateTripPlanRequestSchema.parse(request).requiredPlaceIds).toEqual([]);
    expect(parse([]).success).toBe(true);
  });

  it('takes up to 10 unique ids of 1 to 300 characters', () => {
    expect(MAX_REQUIRED_PLACES).toBe(10);
    expect(parse(ids(10)).data?.requiredPlaceIds).toEqual(ids(10));
    expect(parse(['x'.repeat(300)]).success).toBe(true);
  });

  it.each([[ids(11)], [['a', 'a']], [['']], [['x'.repeat(301)]], ['abc']])('rejects %j', (bad) => {
    expect(parse(bad).success).toBe(false);
  });
});

describe('PlanSettingsSchema', () => {
  const settings = { scope: { kind: 'nearby', radiusKm: 100 }, extraCities: ['MAD'], preferences: ['more_food'] };

  it('keeps only scope, extraCities and preferences of a request', () => {
    expect(PlanSettingsSchema.parse({ ...settings, tripId, locale: 'pl', requiredPlaceIds: ['a'] })).toStrictEqual(settings);
  });

  it.each([
    { extraCities: ['MAD', 'MAD'] },
    { extraCities: ['BCN', 'MAD', 'VLC'] },
    { extraCities: ['Madrid'] },
    { preferences: ['pace_relaxed', 'pace_intense'] },
    { preferences: ['more_food', 'more_food'] },
    { scope: { kind: 'nearby', radiusKm: 150 } },
  ])('rejects %j, like the generate request', (patch) => {
    expect(PlanSettingsSchema.safeParse({ ...settings, ...patch }).success).toBe(false);
    expect(GenerateTripPlanRequestSchema.safeParse({ ...request, ...patch }).success).toBe(false);
  });

  it('is kept on a plan; null is a plan without them', () => {
    expect(TripPlanSchema.parse({ ...plan, settings })).toStrictEqual({ ...plan, settings });
    expect(TripPlanSchema.parse({ ...plan, settings: null })).toStrictEqual({ ...plan, settings: null });
  });

  it('adds no key to an old plan', () => {
    const parsed = TripPlanSchema.parse(plan);
    expect(parsed).toStrictEqual(plan);
    expect(Object.keys(parsed)).toEqual(Object.keys(plan));
  });

  it.each(['junk', {}, { ...settings, extraCities: ['MAD', 'MAD'] }])('unreadable settings %j drop only the settings', (bad) => {
    const parsed = TripPlanSchema.parse({ ...plan, settings: bad });
    expect(parsed.settings).toBeUndefined();
    expect(parsed).toEqual(plan);
  });
});

describe('addedBy (who added a place from Discover)', () => {
  const stored = { ...item, forPeople: ['owner'] };
  const layover = { airportIata: 'DOH', start: '2026-11-02T10:00:00+03:00', end: '2026-11-02T20:00:00+03:00', direction: 'outbound' };
  const layoverItem = { placeId: 'abc', reason: 'Nice', forPeople: ['owner'] };

  it.each(['owner', memberId])('keeps %s on day and layover items', (addedBy) => {
    expect(StoredPlanItemSchema.parse({ ...stored, addedBy })).toStrictEqual({ ...stored, addedBy });
    const parsed = StoredLayoverSchema.parse({ ...layover, items: [{ ...layoverItem, addedBy }] });
    expect(parsed.items[0]!.addedBy).toBe(addedBy);
  });

  it('absent means chosen by AI, with no key added', () => {
    expect(StoredPlanItemSchema.parse(stored)).toStrictEqual(stored);
  });

  it.each(['P1', 'somebody', null, 7])('an unreadable addedBy %j drops only that field', (addedBy) => {
    const parsed = TripPlanSchema.parse({ ...plan, days: [{ date: '2026-11-02', cityIata: 'BCN', items: [{ ...stored, addedBy }] }] });
    expect(parsed.days[0]!.items[0]!.addedBy).toBeUndefined();
    expect(parsed.days[0]!.items[0]).toEqual(stored);
  });

  it('the schemas sent to Gemini know nothing of the new fields', () => {
    const sent = JSON.stringify([planResponseJsonSchema(['BCN']), z.toJSONSchema(GeneratedReplanSchema), searchPlacesParametersJsonSchema(['BCN'])]);
    for (const key of ['addedBy', 'settings', 'requiredPlaceIds']) expect(sent).not.toContain(key);
  });
});

describe('Indonesian locale', () => {
  it('accepts id and rejects de in plan and place details requests', () => {
    expect(GenerateTripPlanRequestSchema.safeParse({ ...request, locale: 'id' }).success).toBe(true);
    expect(GenerateTripPlanRequestSchema.safeParse({ ...request, locale: 'de' }).success).toBe(false);
    expect(PlaceDetailsRequestSchema.safeParse({ placeIds: ['a'], locale: 'id' }).success).toBe(true);
    expect(PlaceDetailsRequestSchema.safeParse({ placeIds: ['a'], locale: 'de' }).success).toBe(false);
  });
});

describe('townPlaceIds (towns picked by the organizer)', () => {
  const ids = (n: number) => Array.from({ length: n }, (_, i) => `town-${i}`);
  const parse = (townPlaceIds: unknown) => GenerateTripPlanRequestSchema.safeParse({ ...request, townPlaceIds });
  const settings = { scope: { kind: 'nearby', radiusKm: 100 }, extraCities: ['MAD'], preferences: ['more_food'] };

  it('defaults to none, so requests from older apps stay valid', () => {
    expect(GenerateTripPlanRequestSchema.parse(request).townPlaceIds).toEqual([]);
  });

  it('takes up to 3 unique ids of 1 to 300 characters', () => {
    expect(MAX_PLAN_TOWNS).toBe(3);
    expect(parse(ids(3)).data?.townPlaceIds).toEqual(ids(3));
    expect(parse(['x'.repeat(300)]).success).toBe(true);
  });

  it.each([[ids(4)], [['a', 'a']], [['']], [['x'.repeat(301)]]])('rejects %j', (bad) => {
    expect(parse(bad).success).toBe(false);
  });

  it('settings keep the towns when given and gain no key when absent', () => {
    expect(PlanSettingsSchema.parse({ ...settings, townPlaceIds: ['a'] })).toStrictEqual({ ...settings, townPlaceIds: ['a'] });
    expect(Object.keys(PlanSettingsSchema.parse(settings))).toEqual(Object.keys(settings));
  });

  it.each([[ids(4)], [['a', 'a']]])('settings reject towns %j', (bad) => {
    expect(PlanSettingsSchema.safeParse({ ...settings, townPlaceIds: bad }).success).toBe(false);
  });

  it('town_unavailable is a known error', () => {
    expect(TripPlanErrorSchema.safeParse({ error: 'town_unavailable' }).success).toBe(true);
  });
});
