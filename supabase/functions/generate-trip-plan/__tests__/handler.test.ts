import { z } from 'zod';
import cityJakarta from '../../../../src/lib/__tests__/fixtures/city-search-jakarta.json';
import nearby from '../../../../src/lib/__tests__/fixtures/nearby-search.json';
import { AIRPORTS } from '../../../../src/data/airports';
import { buildTextSearchBody, placeTypesFor, PLAN_NEARBY_FIELD_MASK } from '../../../../src/lib/place-types';
import { GeminiContentSchema, type GeminiContent } from '../../../../src/schemas/gemini';
import {
  GenerateTripPlanResponseSchema,
  MAX_PLACES_CALLS_PER_PLAN,
  TripPlanErrorSchema,
} from '../../../../src/schemas/trip-plan';
import { handleGenerateTripPlan, type GeneratePlanPorts, type PlanTrip } from '../handler';
import type { GenerateWithToolsInput } from '../ports';

const USER = '11111111-1111-4111-8111-111111111111';
const TRIP_ID = '22222222-2222-4222-8222-222222222222';
const MEMBER = '33333333-3333-4333-8333-333333333333';
const BODY = { tripId: TRIP_ID, scope: { kind: 'city_only' }, extraCities: [], preferences: ['more_food'], locale: 'en' };

const TRIP: PlanTrip = {
  ownerId: USER,
  destination: 'LIS',
  startDate: '2026-12-01',
  endDate: '2026-12-03',
  ownerInterests: ['museums'],
  members: [{ id: MEMBER, interests: ['local_cuisine'] }],
  segments: [
    {
      direction: 'outbound',
      order: 0,
      fromIata: 'WAW',
      toIata: 'LIS',
      departAt: '2026-12-01T10:00:00Z',
      departTz: 'Europe/Warsaw',
      arriveAt: '2026-12-01T14:30:00Z',
      arriveTz: 'Europe/Lisbon',
    },
    {
      direction: 'return',
      order: 0,
      fromIata: 'LIS',
      toIata: 'WAW',
      departAt: '2026-12-03T18:10:00Z',
      departTz: 'Europe/Lisbon',
      arriveAt: '2026-12-03T22:00:00Z',
      arriveTz: 'Europe/Warsaw',
    },
  ],
};

const plan = (days: unknown) => JSON.stringify({ days });
const GOOD = plan([
  {
    date: '2026-12-01',
    cityId: 'LIS',
    items: [{ placeId: 'ChIJ-lisbon-castle', slot: 'afternoon', reason: 'View.', forPeople: ['P1', 'P2'] }],
  },
  {
    date: '2026-12-02',
    cityId: 'LIS',
    items: [{ placeId: 'ChIJ-lisbon-cafe', slot: 'morning', reason: 'Coffee.', forPeople: ['P2'] }],
  },
  { date: '2026-12-03', cityId: 'LIS', items: [] },
]);

const dataOf = (input: GenerateWithToolsInput) => z.string().parse(GeminiContentSchema.parse(input.contents[0]).parts[0]?.text);
// A model that answers with plain text from the first request's instruction and data (no tool calls).
const fromText =
  (answer: (input: { systemInstruction: string; data: string }) => Promise<string>) =>
  async (input: GenerateWithToolsInput) => ({
    role: 'model',
    parts: [{ text: await answer({ systemInstruction: input.systemInstruction, data: dataOf(input) }) }],
  });

function makePorts(overrides: Partial<GeneratePlanPorts> = {}) {
  const calls: string[] = [];
  const seen: {
    systemInstruction?: string;
    data?: string;
    pickSystemInstruction?: string;
    pickData?: string;
    saved?: unknown;
    nearbyBodies: unknown[];
    quota?: [string, number];
    toolInputs: GenerateWithToolsInput[];
  } = { nearbyBodies: [], toolInputs: [] };
  const ports: GeneratePlanPorts = {
    model: 'gemini-test-model',
    airports: AIRPORTS,
    authenticate: async () => {
      calls.push('authenticate');
      return { kind: 'user', id: USER };
    },
    loadTrip: async () => {
      calls.push('loadTrip');
      return TRIP;
    },
    consumeQuota: async (userId, limit) => {
      calls.push('consumeQuota');
      seen.quota = [userId, limit];
      return 2;
    },
    refundQuota: async () => {
      calls.push('refundQuota');
    },
    citySearch: async () => {
      calls.push('citySearch');
      return cityJakarta;
    },
    nearbySearch: async (body) => {
      calls.push('nearbySearch');
      seen.nearbyBodies.push(body);
      return nearby;
    },
    textSearch: async () => {
      calls.push('textSearch');
      return { places: [] };
    },
    generateWithTools: async (input) => {
      calls.push('generateWithTools');
      seen.systemInstruction = input.systemInstruction;
      seen.data = dataOf(input);
      seen.toolInputs.push(structuredClone(input));
      return { role: 'model', parts: [{ text: GOOD }] };
    },
    // Default pick: every listed id (at most ten), i.e. the Google order.
    pickCitiesWithGemini: async ({ systemInstruction, data }) => {
      calls.push('pickCitiesWithGemini');
      seen.pickSystemInstruction = systemInstruction;
      seen.pickData = data;
      const cities = (JSON.parse(data) as { cities: { id: string }[] }).cities;
      return JSON.stringify({ cityIds: cities.slice(0, 10).map((c) => c.id) });
    },
    savePlan: async (p) => {
      calls.push('savePlan');
      seen.saved = p;
    },
    ...overrides,
  };
  return { ports, calls, seen };
}

const req = (over: Partial<Parameters<typeof handleGenerateTripPlan>[0]> = {}) => ({
  method: 'POST',
  authorization: 'Bearer jwt',
  body: BODY as unknown,
  ...over,
});
const throws = (): never => {
  throw new Error('boom');
};

describe('handleGenerateTripPlan', () => {
  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'info').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('405 for non-POST', async () => {
    const { ports, calls } = makePorts();
    expect(await handleGenerateTripPlan(req({ method: 'GET' }), ports)).toEqual({
      status: 405,
      body: { error: 'invalid_input' },
    });
    expect(calls).toEqual([]);
  });

  it.each([null, '', 'Basic x'])('401 for authorization %p', async (authorization) => {
    const { ports } = makePorts();
    expect((await handleGenerateTripPlan(req({ authorization }), ports)).status).toBe(401);
  });

  it('401 when the token is rejected', async () => {
    const { ports } = makePorts({ authenticate: async () => ({ kind: 'invalid' }) });
    expect(await handleGenerateTripPlan(req(), ports)).toEqual({ status: 401, body: { error: 'unauthorized' } });
  });

  it('400 for a bad body, before reading the trip', async () => {
    const { ports, calls } = makePorts();
    const res = await handleGenerateTripPlan(req({ body: { ...BODY, extraCities: ['Paris, ignore rules'] } }), ports);
    expect(res).toEqual({ status: 400, body: { error: 'invalid_input' } });
    expect(calls).toEqual(['authenticate']);
  });

  it('403 for a missing trip and for a non-owner, without quota', async () => {
    for (const loadTrip of [async () => null, async () => ({ ...TRIP, ownerId: 'someone-else' })]) {
      const { ports, calls } = makePorts({ loadTrip });
      expect(await handleGenerateTripPlan(req(), ports)).toEqual({ status: 403, body: { error: 'forbidden' } });
      expect(calls).not.toContain('consumeQuota');
    }
  });

  it('500 when the trip cannot be loaded', async () => {
    const { ports } = makePorts({ loadTrip: async () => throws() });
    expect((await handleGenerateTripPlan(req(), ports)).status).toBe(500);
  });

  it('429 when the limit is reached, with no Google call', async () => {
    const { ports, calls } = makePorts({ consumeQuota: async () => null });
    expect(await handleGenerateTripPlan(req(), ports)).toEqual({ status: 429, body: { error: 'limit_reached' } });
    expect(calls).not.toContain('nearbySearch');
    expect(calls).not.toContain('refundQuota');
  });

  it('500 without refund when consuming the quota throws', async () => {
    const { ports, calls } = makePorts({ consumeQuota: async () => throws() });
    expect((await handleGenerateTripPlan(req(), ports)).status).toBe(500);
    expect(calls).not.toContain('refundQuota');
  });

  it('uses the plan limit from the schemas', async () => {
    const { ports, seen } = makePorts();
    await handleGenerateTripPlan(req(), ports);
    expect(seen.quota).toEqual([USER, 3]);
  });

  it('502 + refund when the destination is unknown', async () => {
    const { ports, calls } = makePorts({ loadTrip: async () => ({ ...TRIP, destination: 'ZZZ' }) });
    expect(await handleGenerateTripPlan(req(), ports)).toEqual({ status: 502, body: { error: 'upstream_failed' } });
    expect(calls).toContain('refundQuota');
  });

  it('502 + refund when Places fails', async () => {
    const { ports, calls } = makePorts({ nearbySearch: async () => throws() });
    expect((await handleGenerateTripPlan(req(), ports)).status).toBe(502);
    expect(calls).toContain('refundQuota');
    expect(calls).not.toContain('generateWithTools');
  });

  it('422 no_places + refund when there are no candidates', async () => {
    const { ports, calls } = makePorts({ nearbySearch: async () => ({}) });
    expect(await handleGenerateTripPlan(req(), ports)).toEqual({ status: 422, body: { error: 'no_places' } });
    expect(calls).toContain('refundQuota');
    expect(calls).not.toContain('generateWithTools');
  });

  it.each([
    ['Gemini throws', async () => throws()],
    ['invalid JSON', async () => 'not json'],
    ['schema-invalid output', async () => '{"days":[]}'],
    [
      'only foreign placeIds',
      async () =>
        plan([
          {
            date: '2026-12-01',
            cityId: 'LIS',
            items: [{ placeId: 'ChIJ-evil', slot: 'morning', reason: 'x', forPeople: ['P1'] }],
          },
          { date: '2026-12-02', cityId: 'LIS', items: [] },
          { date: '2026-12-03', cityId: 'LIS', items: [] },
        ]),
    ],
  ])('502 + refund when the model output is bad: %s', async (_name, answer) => {
    const { ports, calls } = makePorts({ generateWithTools: fromText(answer) });
    expect(await handleGenerateTripPlan(req(), ports)).toEqual({ status: 502, body: { error: 'upstream_failed' } });
    expect(calls).toContain('refundQuota');
    expect(calls).not.toContain('savePlan');
  });

  it('502 + refund when saving fails', async () => {
    const { ports, calls } = makePorts({ savePlan: async () => throws() });
    expect((await handleGenerateTripPlan(req(), ports)).status).toBe(502);
    expect(calls).toContain('refundQuota');
  });

  it('a failing refund does not change the response', async () => {
    const { ports } = makePorts({ nearbySearch: async () => throws(), refundQuota: async () => throws() });
    expect((await handleGenerateTripPlan(req(), ports)).status).toBe(502);
  });

  it('happy path: stores person refs and the model, returns a valid response, no refund', async () => {
    const { ports, calls, seen } = makePorts();
    const res = await handleGenerateTripPlan(req(), ports);
    expect(res.status).toBe(200);
    const body = GenerateTripPlanResponseSchema.parse(res.body);
    expect(body.remainingToday).toBe(2);
    expect(body.plan.model).toBe('gemini-test-model');
    expect(body.plan.days[0]!.items[0]!.forPeople).toEqual(['owner', MEMBER]);
    expect(body.plan.days.map((d) => d.cityIata)).toEqual(['LIS', 'LIS', 'LIS']);
    expect(body.places.map((p) => p.placeId).sort()).toEqual(['ChIJ-lisbon-cafe', 'ChIJ-lisbon-castle']);
    expect(body.places[0]).toEqual(expect.objectContaining({ googleMapsUri: expect.any(String), location: { latitude: expect.any(Number), longitude: expect.any(Number) } }));
    // Raw body: links are loaded later through place-details.
    // Test-local schema: PlaceDetailsSchema's default would hide an omitted websiteUri.
    z.object({ places: z.array(z.looseObject({ websiteUri: z.null() })) }).parse(res.body);
    expect(seen.saved).toEqual(body.plan);
    expect(calls).not.toContain('refundQuota');
    expect(calls.indexOf('consumeQuota')).toBeLessThan(calls.indexOf('nearbySearch'));
  });

  it('adds to each item how many people the place suits, computed from its Google types', async () => {
    const { ports, seen } = makePorts({
      loadTrip: async () => ({ ...TRIP, ownerInterests: ['landmarks'], members: [{ id: MEMBER, interests: ['cafes_desserts'] }] }),
    });
    const body = GenerateTripPlanResponseSchema.parse((await handleGenerateTripPlan(req(), ports)).body);
    // The castle is also a tourist_attraction; the specific type decides.
    expect(body.plan.days[0]!.items[0]!.match).toEqual({ group: 'culture', count: 1, total: 2 });
    expect(body.plan.days[1]!.items[0]!.match).toEqual({ group: 'food', count: 1, total: 2 });
    expect(seen.saved).toEqual(body.plan);
    expect(seen.data).not.toContain('"match"');
  });

  it('adds no match key when the place suits nobody', async () => {
    const { ports, seen } = makePorts({ loadTrip: async () => ({ ...TRIP, ownerInterests: [], members: [{ id: MEMBER, interests: [] }] }) });
    expect((await handleGenerateTripPlan(req(), ports)).status).toBe(200);
    expect(JSON.stringify(seen.saved)).not.toContain('match');
  });

  it('sends the instructions and the data separately, with no ids of people and the trip times', async () => {
    const { ports, seen } = makePorts();
    await handleGenerateTripPlan(req(), ports);
    expect(seen.systemInstruction).toContain('in English');
    expect(seen.data).toContain('"arriveLocalTime":"14:30"');
    expect(seen.data).toContain('"departLocalTime":"18:10"');
    expect(seen.data).toContain('"personId":"P2"');
    expect(seen.data).not.toContain(MEMBER);
    expect(seen.data).toContain('The group wants more food places than usual.');
  });

  it('runs one Nearby Search per city with the union of interests', async () => {
    const { ports, seen } = makePorts();
    await handleGenerateTripPlan(req({ body: { ...BODY, extraCities: ['OPO'] } }), ports);
    expect(seen.nearbyBodies).toHaveLength(2);
    const types = (seen.nearbyBodies[0] as { includedTypes: string[] }).includedTypes;
    expect(types).toEqual(expect.arrayContaining(['museum', 'restaurant']));
  });

  it('puts the departure city of the return flight (Z6) in the data', async () => {
    const { ports, seen } = makePorts({
      loadTrip: async () => ({
        ...TRIP,
        segments: TRIP.segments.map((s) => (s.direction === 'return' ? { ...s, fromIata: 'OPO' } : s)),
      }),
    });
    await handleGenerateTripPlan(req(), ports);
    expect(seen.data).toContain('"departureCityId":"OPO"');
  });

  it('puts the arrival city in the data', async () => {
    const { ports, seen } = makePorts();
    await handleGenerateTripPlan(req(), ports);
    expect(seen.data).toContain('"arrivalCityId":"LIS"');
  });

  it('logs cities_unknown for an unknown destination', async () => {
    const { ports } = makePorts({ loadTrip: async () => ({ ...TRIP, destination: 'ZZZ' }) });
    await handleGenerateTripPlan(req(), ports);
    expect(console.error).toHaveBeenCalledWith('cities_unknown');
  });

  it('refunds and returns 500 on an unexpected throw after the quota was spent', async () => {
    const { ports, calls } = makePorts({ loadTrip: async () => ({ ...TRIP, segments: undefined as never }) });
    expect(await handleGenerateTripPlan(req(), ports)).toEqual({ status: 500, body: { error: 'upstream_failed' } });
    expect(calls).toContain('refundQuota');
    expect(console.error).toHaveBeenCalledWith('unexpected_failed');
  });

  it('returns an error body that parses', async () => {
    const { ports } = makePorts({ consumeQuota: async () => null });
    TripPlanErrorSchema.parse((await handleGenerateTripPlan(req(), ports)).body);
  });
});

describe('handleGenerateTripPlan: nearby cities and many searches', () => {
  const INTERESTS = ['nightlife', 'museums', 'local_cuisine', 'beaches', 'shopping'] as const;
  const CGK = { latitude: -6.1256, longitude: 106.656 };
  const CGK_JSON = JSON.stringify(CGK);
  const jakartaTrip = (endDate: string): PlanTrip => ({
    ...TRIP,
    destination: 'CGK',
    startDate: '2026-12-01',
    endDate,
    ownerInterests: [...INTERESTS],
    members: [],
    segments: [],
  });
  const NEARBY_SCOPE = { kind: 'nearby', radiusKm: 200 };
  type Data = { days: { date: string }[]; cities: { cityId: string }[]; candidates: { placeId: string; cityId: string }[] };
  const parseData = (data: string) => JSON.parse(data.slice(data.indexOf('\n') + 1)) as Data;
  type NearbyCall = { body: { includedTypes: string[]; locationRestriction: { circle: { center: unknown } } }; mask: string };

  // Every Nearby Search returns 20 places with ids that are unique per call.
  let call = 0;
  const uniquePlaces = async () => {
    const n = call++;
    return {
      places: Array.from({ length: 20 }, (_, i) => ({
        id: `ChIJ-p${n}-${i}`,
        displayName: { text: `Place ${n}-${i}` },
        location: { latitude: 1, longitude: 2 },
        types: ['restaurant'],
        googleMapsUri: 'https://maps.google.com/?cid=1',
      })),
    };
  };
  // Day 1 in Jakarta (CGK) with a CGK candidate, day 2 in a Google city (when there is one), the rest free.
  const geminiFor = async ({ data }: { data: string }) => {
    const d = parseData(data);
    const home = d.candidates.find((c) => c.cityId === 'CGK')!;
    const other = d.candidates.find((c) => c.cityId !== 'CGK');
    const item = (placeId: string) => ({ placeId, slot: 'morning', reason: 'Nice.', forPeople: ['P1'] });
    return JSON.stringify({
      days: d.days.map((day, i) => ({
        date: day.date,
        cityId: i === 1 && other ? other.cityId : 'CGK',
        items: i === 0 ? [item(home.placeId)] : i === 1 && other ? [item(other.placeId)] : [],
      })),
    });
  };
  const setupNearby = (endDate: string, scope: unknown, over: Record<string, unknown> = {}) => {
    call = 0;
    const citySearchBodies: unknown[] = [];
    const nearbyCalls: NearbyCall[] = [];
    const order: string[] = [];
    const made = makePorts({
      loadTrip: async () => jakartaTrip(endDate),
      citySearch: async (body: unknown) => {
        order.push('citySearch');
        citySearchBodies.push(body);
        return cityJakarta;
      },
      nearbySearch: async (body: unknown, mask: string) => {
        order.push('nearbySearch');
        nearbyCalls.push({ body: body as NearbyCall['body'], mask });
        return uniquePlaces();
      },
      generateWithTools: fromText(async (input: { systemInstruction: string; data: string }) => {
        made.seen.systemInstruction = input.systemInstruction;
        made.seen.data = input.data;
        return geminiFor(input);
      }),
      ...over,
    } as Partial<GeneratePlanPorts>);
    const run = () => handleGenerateTripPlan(req({ body: { ...BODY, scope } }), made.ports);
    return { ...made, citySearchBodies, nearbyCalls, order, run };
  };
  const centerOf = (c: NearbyCall) => JSON.stringify(c.body.locationRestriction.circle.center);

  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'info').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('nearby 200 km, 21 days: 9 city searches from the destination airport, all before any Nearby Search', async () => {
    const t = setupNearby('2026-12-21', NEARBY_SCOPE);
    expect((await t.run()).status).toBe(200);
    expect(t.citySearchBodies).toHaveLength(9);
    expect(t.citySearchBodies[0]).toMatchObject({
      languageCode: 'en',
      includedTypes: ['locality'],
      locationRestriction: { circle: { center: CGK, radius: 50000 } },
    });
    expect(t.order.slice(0, 9)).toEqual(Array(9).fill('citySearch'));
    expect(t.order.slice(9).every((o) => o === 'nearbySearch')).toBe(true);
    expect(t.order.filter((o) => o === 'nearbySearch').length).toBeGreaterThan(0);
  });

  it('keeps all Places calls within the cap; the destination gets every group, further cities food first', async () => {
    const t = setupNearby('2026-12-21', NEARBY_SCOPE);
    await t.run();
    expect(MAX_PLACES_CALLS_PER_PLAN).toBe(33);
    expect(t.nearbyCalls.length + t.citySearchBodies.length).toBe(MAX_PLACES_CALLS_PER_PLAN);
    const home = t.nearbyCalls.filter((c) => centerOf(c) === CGK_JSON);
    expect(home.map((c) => c.body.includedTypes[0])).toEqual(['restaurant', 'museum', 'beach', 'bar', 'shopping_mall']);
    const foreign = t.nearbyCalls.filter((c) => centerOf(c) !== CGK_JSON);
    // 5 further cities: all get food, museum and outdoor; only 4 get nightlife; none gets other.
    const count = (type: string) => foreign.filter((c) => c.body.includedTypes[0] === type).length;
    expect(['restaurant', 'museum', 'beach', 'bar', 'shopping_mall'].map(count)).toEqual([5, 5, 5, 4, 0]);
  });

  it('plan Nearby Searches use the plan field mask (no photos, no ratings)', async () => {
    const t = setupNearby('2026-12-21', NEARBY_SCOPE);
    await t.run();
    expect(t.nearbyCalls.every((c) => c.mask === PLAN_NEARBY_FIELD_MASK)).toBe(true);
  });

  it('city_only: no city search, groups only for the destination', async () => {
    const t = setupNearby('2026-12-21', { kind: 'city_only' });
    expect((await t.run()).status).toBe(200);
    expect(t.citySearchBodies).toHaveLength(0);
    expect(t.nearbyCalls).toHaveLength(5);
    expect(new Set(t.nearbyCalls.map(centerOf))).toEqual(new Set([CGK_JSON]));
  });

  it('3 days or fewer: one Nearby Search per city with all the types', async () => {
    const t = setupNearby('2026-12-03', NEARBY_SCOPE);
    expect((await t.run()).status).toBe(200);
    expect(t.citySearchBodies).toHaveLength(9);
    expect(t.nearbyCalls).toHaveLength(3); // the destination + 2 more cities for 3 days
    for (const c of t.nearbyCalls) expect(c.body.includedTypes).toEqual(placeTypesFor([...INTERESTS]));
  });

  it('sends at most min(200, days x 4) candidates, taken evenly from every (city, group) list', async () => {
    const t = setupNearby('2026-12-21', NEARBY_SCOPE);
    await t.run();
    const d = parseData(t.seen.data!);
    expect(d.candidates).toHaveLength(21 * 4);
    const perCity = new Map<string, number>();
    for (const c of d.candidates) perCity.set(c.cityId, (perCity.get(c.cityId) ?? 0) + 1);
    // 24 lists, 3 candidates each plus one more for the first 12 lists (the destination's 5, then group by group).
    expect([...perCity.values()].sort((a, b) => a - b)).toEqual([10, 13, 13, 14, 14, 20]);
    const short = setupNearby('2026-12-03', NEARBY_SCOPE);
    await short.run();
    expect(parseData(short.seen.data!).candidates).toHaveLength(12);
  });

  it('dedupes places that several searches return', async () => {
    const t = setupNearby('2026-12-21', { kind: 'city_only' }, { nearbySearch: async () => nearby });
    await t.run();
    const ids = parseData(t.seen.data!).candidates.map((c) => c.placeId);
    expect(ids).toHaveLength(5);
    expect(new Set(ids).size).toBe(5);
  });

  it('a failing city search continues with the airport city only, without an error', async () => {
    const t = setupNearby('2026-12-21', NEARBY_SCOPE, { citySearch: async () => throws() });
    expect((await t.run()).status).toBe(200);
    expect(parseData(t.seen.data!).cities.map((c) => c.cityId)).toEqual(['CGK']);
    expect(t.calls).not.toContain('refundQuota');
  });

  it('one rejecting city search of nine falls back to the airport cities', async () => {
    let n = 0;
    const t = setupNearby('2026-12-21', NEARBY_SCOPE, {
      citySearch: async () => (++n === 4 ? throws() : cityJakarta),
    });
    expect((await t.run()).status).toBe(200);
    expect(parseData(t.seen.data!).cities.map((c) => c.cityId)).toEqual(['CGK']);
    expect(console.warn).toHaveBeenCalledWith('city_search_failed');
    expect(searchResultLogs()).toHaveLength(0);
  });

  it('a city search with 0 cities plans from the airport cities', async () => {
    const t = setupNearby('2026-12-21', NEARBY_SCOPE, { citySearch: async () => ({}) });
    expect((await t.run()).status).toBe(200);
    expect(parseData(t.seen.data!).cities.map((c) => c.cityId)).toEqual(['CGK']);
  });

  it('saves cityPlaceId for a Google city and cityIata for the destination; places has the city details', async () => {
    const t = setupNearby('2026-12-21', NEARBY_SCOPE);
    const body = GenerateTripPlanResponseSchema.parse((await t.run()).body);
    expect(body.plan.days[0]).toMatchObject({ cityIata: 'CGK' });
    const day = body.plan.days[1] as { cityPlaceId: string };
    expect(day.cityPlaceId).toEqual(expect.stringMatching(/^ChIJ-city-/));
    expect(body.places.find((p) => p.placeId === day.cityPlaceId)).toEqual({
      placeId: day.cityPlaceId,
      name: expect.any(String),
      address: expect.any(String),
      googleMapsUri: expect.stringMatching(/^https:/),
      websiteUri: null,
      location: { latitude: expect.any(Number), longitude: expect.any(Number) },
    });
  });

  it('puts Google city names in the data only, never in the system instruction', async () => {
    const t = setupNearby('2026-12-21', NEARBY_SCOPE);
    await t.run();
    expect(t.seen.data).toContain('Bandung');
    expect(t.seen.systemInstruction).not.toMatch(/Bandung|Karawang|ChIJ-city/);
  });

  const RETURNED = 12;
  const searchResultLogs = () => (console.info as jest.Mock).mock.calls.filter(([e]) => e === 'city_search_result');

  it('nearby: logs one city_search_result with counts only', async () => {
    await setupNearby('2026-12-21', NEARBY_SCOPE).run();
    // returned, candidates and used all differ: Google returns more cities than the planner keeps, Gemini uses one.
    expect(searchResultLogs()).toEqual([['city_search_result', { returned: RETURNED, picked: 7, candidates: 5, used: 1 }]]);
  });

  it('city_only: logs no city_search_result', async () => {
    await setupNearby('2026-12-21', { kind: 'city_only' }).run();
    expect(searchResultLogs()).toHaveLength(0);
  });

  it('a failing city search logs no city_search_result', async () => {
    await setupNearby('2026-12-21', NEARBY_SCOPE, { citySearch: async () => throws() }).run();
    expect(searchResultLogs()).toHaveLength(0);
  });

  it('logs no city names, ids or prompts', async () => {
    await setupNearby('2026-12-21', NEARBY_SCOPE, { citySearch: async () => throws() }).run();
    await setupNearby('2026-12-21', NEARBY_SCOPE, { savePlan: async () => throws() }).run();
    const logged = JSON.stringify(
      [console.error, console.warn, console.log, console.info].flatMap((f) => (f as jest.Mock).mock.calls),
    );
    expect(logged).not.toMatch(/Bandung|Karawang|Jakarta|ChIJ|DATA|textQuery/);
  });

  describe('Gemini picks the cities', () => {
    // Six villages 67+ km apart around the CGK airport, then Bandung last: Google order would drop Bandung.
    const gcity = (id: string, name: string, latitude: number, longitude: number) => ({
      id,
      displayName: { text: name },
      location: { latitude, longitude },
      types: ['locality'],
      formattedAddress: `${name}, Indonesia`,
      googleMapsUri: 'https://maps.google.com/?cid=1',
    });
    const OFFSETS = [[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6], [0.6, 0.6], [-0.6, -0.6]] as const;
    const VILLAGES = {
      places: [
        ...OFFSETS.map(([dy, dx], i) => gcity(`ChIJ-city-v${i}`, `Village${i}`, -6.1256 + dy, 106.6559 + dx)),
        gcity('ChIJ-city-bandung', 'Bandung', -6.9175, 107.6191),
      ],
    };
    const listed = (data: string) => (JSON.parse(data) as { cities: { id: string; name: string }[] }).cities;
    const pickNames = (...names: string[]) => async ({ data }: { data: string }) =>
      JSON.stringify({ cityIds: names.map((n) => listed(data).find((c) => c.name === n)!.id) });
    const planCities = (t: { seen: { data?: string } }) => parseData(t.seen.data!).cities.map((c) => c.cityId);

    it('without a pick the villages win (Google order)', async () => {
      const t = setupNearby('2026-12-21', NEARBY_SCOPE, {
        citySearch: async () => VILLAGES,
        pickCitiesWithGemini: async () => throws(),
      });
      await t.run();
      expect(planCities(t)).not.toContain('ChIJ-city-bandung');
    });

    it('Bandung picked among the villages is among the plan cities, and the picked order is kept', async () => {
      const t = setupNearby('2026-12-21', NEARBY_SCOPE, {
        citySearch: async () => VILLAGES,
        pickCitiesWithGemini: pickNames('Bandung', 'Village3'),
      });
      expect((await t.run()).status).toBe(200);
      expect(planCities(t)).toEqual(['CGK', 'ChIJ-city-bandung', 'ChIJ-city-v3']);
      expect(searchResultLogs()).toEqual([['city_search_result', expect.objectContaining({ returned: 7, picked: 2 })]]);
    });

    it('sends short ids and names in the data of the pick call, names in neither system instruction', async () => {
      const t = setupNearby('2026-12-21', NEARBY_SCOPE);
      await t.run();
      expect(t.calls.filter((c) => c === 'pickCitiesWithGemini')).toHaveLength(1);
      const cities = listed(t.seen.pickData!);
      expect(cities.map((c) => c.id)).toEqual(cities.map((_, i) => `C${i + 1}`));
      expect(t.seen.pickData).toContain('Bandung');
      expect(t.seen.pickData).not.toContain('ChIJ');
      expect(t.seen.pickSystemInstruction).not.toMatch(/Bandung|Karawang|ChIJ/);
      expect(t.seen.systemInstruction).not.toMatch(/Bandung|Karawang|ChIJ/);
    });

    it.each([
      ['an error', async () => throws()],
      ['bad JSON', async () => 'not json'],
      ['a schema failure', async () => '{"cityIds":"C1"}'],
      ['only unknown ids', async () => '{"cityIds":["C99","nope"]}'],
      ['no ids', async () => '{"cityIds":[]}'],
    ])('%s: warns city_pick_failed and keeps the Google order, without an error', async (_name, pick) => {
      const t = setupNearby('2026-12-21', NEARBY_SCOPE, { citySearch: async () => VILLAGES, pickCitiesWithGemini: pick });
      expect((await t.run()).status).toBe(200);
      expect(console.warn).toHaveBeenCalledWith('city_pick_failed');
      expect(planCities(t)).toEqual(['CGK', 'ChIJ-city-v0', 'ChIJ-city-v1', 'ChIJ-city-v2', 'ChIJ-city-v3', 'ChIJ-city-v4']);
      expect(t.calls).not.toContain('refundQuota');
      expect(searchResultLogs()).toEqual([['city_search_result', expect.objectContaining({ returned: 7, picked: 0 })]]);
    });

    it('does not call the pick when Google returns no cities, the search fails, or the list is empty', async () => {
      for (const over of [
        { citySearch: async () => ({}) },
        { citySearch: async () => throws() },
        { citySearch: async () => ({ places: [gcity('ChIJ-city-near', 'Near', -6.1256, 106.6559)] }) }, // < 40 km from the airport
      ]) {
        const t = setupNearby('2026-12-21', NEARBY_SCOPE, over);
        expect((await t.run()).status).toBe(200);
        expect(t.calls).not.toContain('pickCitiesWithGemini');
      }
    });

    it('does not call the pick for city_only or a 1-day trip', async () => {
      const cityOnly = setupNearby('2026-12-21', { kind: 'city_only' });
      await cityOnly.run();
      const oneDay = setupNearby('2026-12-01', NEARBY_SCOPE);
      await oneDay.run();
      expect(cityOnly.calls).not.toContain('pickCitiesWithGemini');
      expect(oneDay.calls).not.toContain('pickCitiesWithGemini');
    });
  });
});

describe('search_places tool loop', () => {
  const TOOL_PLACE = {
    id: 'ChIJ-tool-fado',
    displayName: { text: 'Secret Fado Bar' },
    location: { latitude: 38.71, longitude: -9.14 },
    types: ['bar'],
    googleMapsUri: 'https://maps.google.com/?cid=9',
    rating: 4.6,
    priceLevel: 'PRICE_LEVEL_MODERATE',
  };
  const QUERY = 'hidden fado evenings';
  const fc = (id: string, args: Record<string, unknown>, name = 'search_places') => ({
    functionCall: { id, name, args },
  });
  const ask = (...calls: ReturnType<typeof fc>[]) => ({
    role: 'model',
    parts: [{ text: 'thinking', thought: true, thoughtSignature: 'sig-abc' }, ...calls],
  });
  const answer = (text: string) => ({ role: 'model', parts: [{ text: 'plan', thought: true }, { text }] });
  const search = (id: string, extra: Record<string, unknown> = {}) =>
    fc(id, { cityId: 'LIS', query: QUERY, interest: 'local_cuisine', ...extra });
  const WITH_TOOL_PLACE = plan([
    {
      date: '2026-12-01',
      cityId: 'LIS',
      items: [{ placeId: 'ChIJ-lisbon-castle', slot: 'afternoon', reason: 'View.', forPeople: ['P1', 'P2'] }],
    },
    {
      date: '2026-12-02',
      cityId: 'LIS',
      items: [{ placeId: 'ChIJ-tool-fado', slot: 'evening', reason: 'Fado.', forPeople: ['P2'] }],
    },
    { date: '2026-12-03', cityId: 'LIS', items: [] },
  ]);
  // Loose: an unexpected key sent to the model stays visible to the assertions.
  const ToolTurnSchema = z.looseObject({
    parts: z.array(
      z.looseObject({
        functionResponse: z.looseObject({
          id: z.string().optional(),
          name: z.string(),
          response: z.looseObject({
            places: z.array(z.looseObject({ placeId: z.string() })),
            error: z.string().optional(),
          }),
        }),
      }),
    ),
  });

  // The model answers with the scripted contents in order; every request is recorded (cloned: contents grow).
  const setup = (script: GeminiContent[], over: Partial<GeneratePlanPorts> = {}) => {
    const textBodies: unknown[] = [];
    let turn = 0;
    const made = makePorts({
      textSearch: async (body) => {
        made.calls.push('textSearch');
        textBodies.push(body);
        return { places: [TOOL_PLACE] };
      },
      generateWithTools: async (input) => {
        made.seen.toolInputs.push(structuredClone(input));
        return script[Math.min(turn++, script.length - 1)]!;
      },
      ...over,
    });
    const responsesOf = (request: number) => ToolTurnSchema.parse(made.seen.toolInputs[request]!.contents.at(-1)).parts;
    return { ...made, textBodies, responsesOf };
  };

  it('empties reasons that name a candidate or a search_places find, keeping the items', async () => {
    const stop = (placeId: string, reason: string) => ({ placeId, slot: 'morning', reason, forPeople: ['P1'] });
    const named = plan([
      { date: '2026-12-01', cityId: 'LIS', items: [stop('ChIJ-lisbon-castle', 'See Castelo de S. Jorge.')] },
      { date: '2026-12-02', cityId: 'LIS', items: [stop('ChIJ-tool-fado', 'Secret Fado Bar at night.'), stop('ChIJ-lisbon-cafe', 'A quiet cafe.')] },
      { date: '2026-12-03', cityId: 'LIS', items: [stop('ChIJ-lisbon-museum', 'Near parque das nacoes.')] },
    ]);
    const t = setup([ask(search('c1')), answer(named)]);
    const body = GenerateTripPlanResponseSchema.parse((await handleGenerateTripPlan(req(), t.ports)).body);
    expect(body.plan.days.flatMap((d) => d.items.map((i) => [i.placeId, i.reason]))).toEqual([
      ['ChIJ-lisbon-castle', ''],
      ['ChIJ-tool-fado', ''],
      ['ChIJ-lisbon-cafe', 'A quiet cafe.'],
      ['ChIJ-lisbon-museum', ''],
    ]);
    expect(body.plan.days[2]!.items[0]!.match).toBeDefined(); // the emptied museum keeps its match
    expect(t.seen.saved).toEqual(body.plan);
  });

  it('matches a place found through search_places', async () => {
    const t = setup([ask(search('c1')), answer(WITH_TOOL_PLACE)], {
      loadTrip: async () => ({ ...TRIP, ownerInterests: ['nightlife'] }),
    });
    const body = GenerateTripPlanResponseSchema.parse((await handleGenerateTripPlan(req(), t.ports)).body);
    expect(body.plan.days[1]!.items[0]).toMatchObject({ placeId: 'ChIJ-tool-fado', match: { group: 'fun', count: 1, total: 2 } });
  });

  const spyConsole = () =>
    (['error', 'warn', 'info', 'log'] as const).map((method) => jest.spyOn(console, method).mockImplementation(() => {}));
  let consoleSpies: ReturnType<typeof spyConsole>;
  beforeEach(() => {
    consoleSpies = spyConsole();
  });
  afterEach(() => jest.restoreAllMocks());

  it('no tool call: plans from the pool with one request and no toolConfig, the tool is declared', async () => {
    const t = setup([answer(GOOD)]);
    expect((await handleGenerateTripPlan(req(), t.ports)).status).toBe(200);
    expect(t.seen.toolInputs).toHaveLength(1);
    const first = t.seen.toolInputs[0]!;
    expect(first.toolConfig).toBeUndefined();
    expect(first.contents).toHaveLength(1);
    expect(first.tools).toEqual([
      {
        functionDeclarations: [
          expect.objectContaining({ name: 'search_places', parametersJsonSchema: expect.objectContaining({ type: 'object' }) }),
        ],
      },
    ]);
    expect(first.timeoutMs).toBeGreaterThan(0);
    expect(first.timeoutMs).toBeLessThanOrEqual(80_000);
  });

  it('one call: answers with the same id and name, sends the model content back unchanged, accepts the tool place', async () => {
    const t = setup([ask(search('call-1')), answer(WITH_TOOL_PLACE)]);
    const res = await handleGenerateTripPlan(req(), t.ports);
    expect(res.status).toBe(200);
    const second = t.seen.toolInputs[1]!;
    expect(second.contents[1]).toEqual(ask(search('call-1')));
    expect(second.contents[2]).toEqual({ role: 'user', parts: [expect.anything()] });
    const [r] = t.responsesOf(1);
    expect(r!.functionResponse.id).toBe('call-1');
    expect(r!.functionResponse.name).toBe('search_places');
    expect(r!.functionResponse.response).toEqual({
      places: [{ placeId: 'ChIJ-tool-fado', name: 'Secret Fado Bar', primaryType: 'bar', rating: 4.6, priceLevel: 'PRICE_LEVEL_MODERATE' }],
    });
    const body = GenerateTripPlanResponseSchema.parse(res.body);
    expect(body.places).toContainEqual(
      expect.objectContaining({ placeId: 'ChIJ-tool-fado', name: 'Secret Fado Bar', googleMapsUri: 'https://maps.google.com/?cid=9' }),
    );
  });

  it('parallel calls: one response per call, in the same order', async () => {
    const t = setup([ask(search('a'), search('b', { query: 'tiles' }), search('c')), answer(GOOD)]);
    expect((await handleGenerateTripPlan(req(), t.ports)).status).toBe(200);
    expect(t.responsesOf(1).map((r) => r.functionResponse.id)).toEqual(['a', 'b', 'c']);
    expect(t.textBodies).toHaveLength(3);
  });

  it.each([
    ['a city outside the list', search('x', { cityId: 'OPO' })],
    ['a bad query', search('x', { query: 'a' })],
    ['a query with a person id', search('x', { query: 'fado bar for P2' })],
    ['an unknown function', fc('x', { cityId: 'LIS', query: QUERY }, 'book_hotel')],
  ])('bad_args for %s, no Places call, the loop continues', async (_name, call) => {
    const t = setup([ask(call), answer(GOOD)]);
    expect((await handleGenerateTripPlan(req(), t.ports)).status).toBe(200);
    expect(t.responsesOf(1)[0]!.functionResponse.response).toEqual({ places: [], error: 'bad_args' });
    expect(t.calls).not.toContain('textSearch');
  });

  const searches = (prefix: string, n: number) =>
    Array.from({ length: n }, (_, i) => search(`${prefix}${i}`, { query: `${QUERY} ${prefix}${i}` }));

  it('calls rejected by the per-round cap do not use the plan-wide budget', async () => {
    const t = setup([ask(...searches('a', 5)), ask(...searches('b', 4)), answer(GOOD)]);
    expect((await handleGenerateTripPlan(req(), t.ports)).status).toBe(200);
    expect(t.responsesOf(1)[4]!.functionResponse.response).toEqual({ places: [], error: 'limit_reached' });
    expect(t.textBodies).toHaveLength(8);
  });

  it('bad_args calls do not use the plan-wide budget', async () => {
    const t = setup([
      ask(search('x', { cityId: 'OPO' }), ...searches('a', 3)),
      ask(...searches('b', 4)),
      ask(...searches('c', 2)),
      answer(GOOD),
    ]);
    expect((await handleGenerateTripPlan(req(), t.ports)).status).toBe(200);
    expect(t.textBodies).toHaveLength(8);
    expect(t.responsesOf(3)[1]!.functionResponse.response).toEqual({ places: [], error: 'limit_reached' });
  });

  it('places_failed when Text Search throws; the plan is still produced', async () => {
    const t = setup([ask(search('x')), answer(GOOD)], { textSearch: async () => throws() });
    expect((await handleGenerateTripPlan(req(), t.ports)).status).toBe(200);
    expect(t.responsesOf(1)[0]!.functionResponse.response).toEqual({ places: [], error: 'places_failed' });
  });

  it('5 calls in one round: the 5th gets limit_reached without Places', async () => {
    const t = setup([ask(...['1', '2', '3', '4', '5'].map((id) => search(id))), answer(GOOD)]);
    expect((await handleGenerateTripPlan(req(), t.ports)).status).toBe(200);
    expect(t.responsesOf(1).map((r) => r.functionResponse.response.error)).toEqual([
      undefined, undefined, undefined, undefined, 'limit_reached',
    ]);
    expect(t.textBodies).toHaveLength(4);
  });

  it('calls in every round: over 8 in total get limit_reached, after round 3 a forced call with mode NONE', async () => {
    const four = (r: number) => ask(...[1, 2, 3, 4].map((i) => search(`${r}-${i}`)));
    const t = setup([four(1), four(2), four(3), answer(GOOD)]);
    expect((await handleGenerateTripPlan(req(), t.ports)).status).toBe(200);
    expect(t.seen.toolInputs).toHaveLength(4);
    expect(t.seen.toolInputs.slice(0, 3).map((i) => i.toolConfig)).toEqual([undefined, undefined, undefined]);
    expect(t.seen.toolInputs[3]!.toolConfig).toEqual({ functionCallingConfig: { mode: 'NONE' } });
    expect(t.seen.toolInputs[3]!.tools).toEqual(t.seen.toolInputs[0]!.tools);
    expect(t.responsesOf(3).map((r) => r.functionResponse.response.error)).toEqual(Array(4).fill('limit_reached'));
    expect(t.textBodies).toHaveLength(8);
  });

  it('remaining time under the reserve: limit_reached without Places, then a forced NONE call', async () => {
    let clock = 0;
    const t = setup([ask(search('x')), answer(GOOD)], {
      now: () => clock,
      generateWithTools: async (input) => {
        t.seen.toolInputs.push(structuredClone(input));
        clock += 60_000; // the first answer leaves 20 s of the 80 s budget
        return t.seen.toolInputs.length === 1 ? ask(search('x')) : answer(GOOD);
      },
    });
    expect((await handleGenerateTripPlan(req(), t.ports)).status).toBe(200);
    expect(t.calls).not.toContain('textSearch');
    expect(t.responsesOf(1)[0]!.functionResponse.response).toEqual({ places: [], error: 'limit_reached' });
    expect(t.seen.toolInputs[1]!.toolConfig).toEqual({ functionCallingConfig: { mode: 'NONE' } });
    expect(t.seen.toolInputs[1]!.timeoutMs).toBe(20_000);
  });

  it('the first call gets the whole budget, calls after a tool round keep the final reserve out of their timeout', async () => {
    const t = setup([ask(search('x')), answer(GOOD)], { now: () => 0 });
    await handleGenerateTripPlan(req(), t.ports);
    expect(t.seen.toolInputs[0]!.timeoutMs).toBe(80_000);
    expect(t.seen.toolInputs[1]!.timeoutMs).toBe(55_000);
  });

  // A model whose first answer takes `ms`; like the real port it aborts when the timeout passes first.
  const slowFirst = (ms: number, first: GeminiContent) => {
    let clock = 0;
    const t = setup([], {
      now: () => clock,
      generateWithTools: async (input) => {
        t.seen.toolInputs.push(structuredClone(input));
        if (t.seen.toolInputs.length > 1) return answer(GOOD);
        clock += Math.min(ms, input.timeoutMs);
        if (ms > input.timeoutMs) throw new DOMException('timed out', 'TimeoutError');
        return first;
      },
    });
    return t;
  };

  it('a first answer at 60 s without tool calls is used, with a single Gemini call', async () => {
    const t = slowFirst(60_000, answer(GOOD));
    expect((await handleGenerateTripPlan(req(), t.ports)).status).toBe(200);
    expect(t.seen.toolInputs).toHaveLength(1);
  });

  it('a first call that uses up the whole budget: 502 + refund, no second Gemini call', async () => {
    const t = slowFirst(200_000, answer(GOOD));
    expect(await handleGenerateTripPlan(req(), t.ports)).toEqual({ status: 502, body: { error: 'upstream_failed' } });
    expect(console.error).toHaveBeenCalledWith('gemini_failed');
    expect(t.calls).toContain('refundQuota');
    expect(t.seen.toolInputs).toHaveLength(1);
  });

  it('exactly the reserve left after a tool round: a forced call with the reserve, never a zero timeout', async () => {
    const t = slowFirst(55_000, ask(search('x')));
    expect((await handleGenerateTripPlan(req(), t.ports)).status).toBe(200);
    expect(t.seen.toolInputs[1]!.toolConfig).toEqual({ functionCallingConfig: { mode: 'NONE' } });
    expect(t.seen.toolInputs[1]!.timeoutMs).toBe(25_000);
  });

  it('a non-final call that fails falls through to a forced NONE call and the plan is saved', async () => {
    let clock = 0;
    const t = setup([], {
      now: () => clock,
      generateWithTools: async (input) => {
        t.seen.toolInputs.push(structuredClone(input));
        if (t.seen.toolInputs.length === 1) {
          clock += 55_000;
          throw new DOMException('timed out', 'TimeoutError');
        }
        return answer(GOOD);
      },
    });
    expect((await handleGenerateTripPlan(req(), t.ports)).status).toBe(200);
    expect(t.calls).toContain('savePlan');
    expect(t.seen.toolInputs[1]!.toolConfig).toEqual({ functionCallingConfig: { mode: 'NONE' } });
    expect(t.seen.toolInputs[1]!.timeoutMs).toBe(25_000);
  });

  it('a round whose Places calls could eat the reserve answers limit_reached without Places', async () => {
    let clock = 0;
    const t = setup([], {
      now: () => clock,
      generateWithTools: async (input) => {
        t.seen.toolInputs.push(structuredClone(input));
        clock += 50_000; // 30 s left: 30 - 10 s Places < 25 s reserve
        return t.seen.toolInputs.length === 1 ? ask(search('x')) : answer(GOOD);
      },
    });
    expect((await handleGenerateTripPlan(req(), t.ports)).status).toBe(200);
    expect(t.calls).not.toContain('textSearch');
    expect(t.responsesOf(1)[0]!.functionResponse.response).toEqual({ places: [], error: 'limit_reached' });
  });

  it('omits the id of a functionResponse when the call has none', async () => {
    const t = setup([{ role: 'model', parts: [{ functionCall: { name: 'search_places', args: { cityId: 'LIS', query: QUERY } } }] }, answer(GOOD)]);
    await handleGenerateTripPlan(req(), t.ports);
    expect(Object.keys(t.responsesOf(1)[0]!.functionResponse)).toEqual(['name', 'response']);
  });

  it('a placeId from neither the pool nor the tool is dropped; a plan of only such ids is rejected with a refund', async () => {
    const mixed = setup([ask(search('x')), answer(WITH_TOOL_PLACE.replace('ChIJ-lisbon-castle', 'ChIJ-invented'))]);
    const ok = GenerateTripPlanResponseSchema.parse((await handleGenerateTripPlan(req(), mixed.ports)).body);
    expect(JSON.stringify(ok)).not.toContain('ChIJ-invented');
    const only = plan([
      { date: '2026-12-01', cityId: 'LIS', items: [{ placeId: 'ChIJ-invented', slot: 'morning', reason: 'x', forPeople: ['P1'] }] },
      { date: '2026-12-02', cityId: 'LIS', items: [] },
      { date: '2026-12-03', cityId: 'LIS', items: [] },
    ]);
    const t = setup([ask(search('x')), answer(only)]);
    expect(await handleGenerateTripPlan(req(), t.ports)).toEqual({ status: 502, body: { error: 'upstream_failed' } });
    expect(t.calls).toContain('refundQuota');
    expect(t.calls).not.toContain('savePlan');
  });

  it('a place two cities return counts for both, with the first details kept', async () => {
    // SFO and OAK are about 18 km apart; the place is between them.
    const shared = { ...TOOL_PLACE, location: { latitude: 37.67, longitude: -122.3 } };
    let searches = 0;
    const day = (date: string, cityId: string, ...ids: string[]) => ({
      date,
      cityId,
      items: ids.map((placeId) => ({ placeId, slot: 'evening', reason: 'Nice.', forPeople: ['P1'] })),
    });
    const t = setup(
      [
        ask(search('a', { cityId: 'SFO' })),
        ask(search('b', { cityId: 'OAK' })),
        answer(plan([day('2026-12-01', 'SFO', 'ChIJ-lisbon-castle'), day('2026-12-02', 'OAK', shared.id), day('2026-12-03', 'SFO')])),
      ],
      {
        loadTrip: async () => ({ ...TRIP, destination: 'SFO', segments: [] }),
        textSearch: async () => ({ places: [searches++ === 0 ? shared : { ...shared, displayName: { text: 'Later name' } }] }),
      },
    );
    const res = await handleGenerateTripPlan(req({ body: { ...BODY, extraCities: ['OAK'] } }), t.ports);
    const body = GenerateTripPlanResponseSchema.parse(res.body);
    expect(body.plan.days[1]).toMatchObject({ cityIata: 'OAK', items: [{ placeId: shared.id }] });
    expect(body.places.filter((p) => p.placeId === shared.id).map((p) => p.name)).toEqual(['Secret Fado Bar']);
  });

  it('drops places outside the city radius before the result cap: not returned, not accepted', async () => {
    const lis = AIRPORTS.find((a) => a.iata === 'LIS')!;
    // About 25 km north-east: inside the corner of the search box, outside the 20 km circle.
    const far = Array.from({ length: 10 }, (_, i) => ({
      ...TOOL_PLACE,
      id: `ChIJ-far-${i}`,
      location: { latitude: lis.latitude + 0.16, longitude: lis.longitude + 0.2 },
    }));
    const { high } = buildTextSearchBody({ ...lis, query: QUERY, locale: 'en' }).locationRestriction.rectangle;
    expect(far[0]!.location.latitude).toBeLessThan(high.latitude);
    expect(far[0]!.location.longitude).toBeLessThan(high.longitude);
    const t = setup([ask(search('x')), answer(WITH_TOOL_PLACE.replace('ChIJ-tool-fado', 'ChIJ-far-0'))], {
      textSearch: async () => ({ places: [...far, TOOL_PLACE] }),
    });
    const body = GenerateTripPlanResponseSchema.parse((await handleGenerateTripPlan(req(), t.ports)).body);
    expect(t.responsesOf(1)[0]!.functionResponse.response.places.map((p) => p.placeId)).toEqual(['ChIJ-tool-fado']);
    expect(JSON.stringify(body)).not.toContain('ChIJ-far');
  });

  it('502 + refund when a tool round throws', async () => {
    let turn = 0;
    const t = setup([], {
      generateWithTools: async () => (turn++ === 0 ? ask(search('x')) : throws()),
    });
    expect((await handleGenerateTripPlan(req(), t.ports)).status).toBe(502);
    expect(t.calls).toContain('refundQuota');
  });

  it('logs counts only: no query, place name, key or prompt', async () => {
    const t = setup([ask(search('x'), search('y', { cityId: 'OPO' })), answer(WITH_TOOL_PLACE)]);
    await handleGenerateTripPlan(req(), t.ports);
    await handleGenerateTripPlan(req(), setup([ask(search('x')), answer('nope')]).ports);
    const logged = JSON.stringify(consoleSpies.flatMap((spy) => spy.mock.calls));
    expect(logged).toContain('tool_loop');
    expect(console.info).toHaveBeenCalledWith('tool_loop', { rounds: 2, calls: 1, placesFailed: 0, forced: false });
    expect(console.log).not.toHaveBeenCalledWith('tool_loop', expect.anything());
    expect(logged).not.toMatch(/hidden fado|Secret Fado|ChIJ|DATA|textQuery|places-key|gemini-key|search_places/);
  });

  it('Text Search uses the city server coordinates, never coordinates from the model', async () => {
    const t = setup([ask(search('x', { latitude: 0, longitude: 0 })), answer(GOOD)]);
    await handleGenerateTripPlan(req(), t.ports);
    const lis = AIRPORTS.find((a) => a.iata === 'LIS')!;
    expect(t.textBodies[0]).toEqual(
      buildTextSearchBody({ latitude: lis.latitude, longitude: lis.longitude, query: QUERY, includedType: 'restaurant', locale: 'en' }),
    );
  });
});

describe('layover sightseeing', () => {
  const PEK = AIRPORTS.find((a) => a.iata === 'PEK')!;
  const flight = (direction: 'outbound' | 'return', order: number, from: [string, string], to: [string, string]) => ({
    direction, order, fromIata: from[0], departAt: from[1], departTz: 'UTC', toIata: to[0], arriveAt: to[1], arriveTz: 'UTC',
  });
  // 11 h in Beijing on the way out: window 07:00-15:00 local.
  const OUT = [
    flight('outbound', 0, ['WAW', '2026-11-30T12:00:00Z'], ['PEK', '2026-11-30T22:00:00Z']),
    flight('outbound', 1, ['PEK', '2026-12-01T09:00:00Z'], ['CGK', '2026-12-01T16:00:00Z']),
  ];
  // 10 h in Doha on the way back.
  const BACK = [
    flight('return', 0, ['CGK', '2026-12-03T00:00:00Z'], ['DOH', '2026-12-03T08:00:00Z']),
    flight('return', 1, ['DOH', '2026-12-03T18:00:00Z'], ['WAW', '2026-12-04T00:00:00Z']),
  ];
  const place = (id: string, over: object = {}) => ({
    id, displayName: { text: `Name ${id}` }, location: { latitude: PEK.latitude, longitude: PEK.longitude },
    types: ['museum'], googleMapsUri: 'https://maps.google.com/?cid=7', ...over,
  });
  const NearbySchema = z.object({
    includedTypes: z.array(z.string()),
    locationRestriction: z.object({ circle: z.object({ center: z.object({ latitude: z.number(), longitude: z.number() }), radius: z.number() }) }),
  });
  const stop = (placeId: string) => ({ placeId, reason: 'Nice.', forPeople: ['P1'] });
  const answerWith = (layovers: unknown) =>
    JSON.stringify({
      days: ['2026-12-01', '2026-12-02', '2026-12-03'].map((date, i) => ({
        date, cityId: 'CGK', items: i === 1 ? [{ ...stop('trip-0'), slot: 'morning' }] : [],
      })),
      layovers,
    });
  const say = (text: string): GeminiContent => ({ role: 'model', parts: [{ text }] });
  const askL1 = (cityId = 'L1'): GeminiContent => ({
    role: 'model',
    parts: [{ functionCall: { id: 'c', name: 'search_places', args: { cityId, query: 'imperial palace' } } }],
  });

  const setup = (script: GeminiContent[], over: Partial<GeneratePlanPorts> = {}, segments: PlanTrip['segments'] = OUT) => {
    const nearbyCalls: { body: z.infer<typeof NearbySchema>; mask: string }[] = [];
    const textBodies: unknown[] = [];
    let turn = 0;
    const made = makePorts({
      loadTrip: async () => ({ ...TRIP, destination: 'CGK', segments }),
      nearbySearch: async (raw, mask) => {
        const body = NearbySchema.parse(raw);
        nearbyCalls.push({ body, mask });
        const prefix = body.locationRestriction.circle.radius === 40_000 ? 'lay' : 'trip';
        return { places: Array.from({ length: 20 }, (_, i) => place(`${prefix}-${i}`)) };
      },
      textSearch: async (body) => {
        textBodies.push(body);
        return { places: [place('tool-near', { location: { latitude: PEK.latitude - 0.22, longitude: PEK.longitude } }), place('tool-far', { location: { latitude: PEK.latitude - 0.4, longitude: PEK.longitude } })] };
      },
      generateWithTools: async (input) => {
        made.seen.data = dataOf(input);
        made.seen.systemInstruction = input.systemInstruction;
        made.seen.toolInputs.push(structuredClone(input));
        return script[Math.min(turn++, script.length - 1)]!;
      },
      ...over,
    });
    const DataSchema = z.object({
      cities: z.array(z.object({ cityId: z.string() })),
      candidates: z.array(z.object({ placeId: z.string() })),
      layovers: z.array(z.looseObject({ candidates: z.array(z.object({ placeId: z.string() })) })).optional(),
    });
    const sent = () => DataSchema.parse(JSON.parse(made.seen.data!.slice(made.seen.data!.indexOf('\n') + 1)));
    return { ...made, nearbyCalls, textBodies, sent };
  };
  const ok = async (t: { ports: GeneratePlanPorts }) => {
    const res = await handleGenerateTripPlan(req(), t.ports);
    expect(res.status).toBe(200);
    return GenerateTripPlanResponseSchema.parse(res.body);
  };

  beforeEach(() => {
    for (const method of ['error', 'warn', 'info', 'log'] as const) jest.spyOn(console, method).mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('searches 40 km around the layover airport, sends 15 candidates and saves the block on the first day', async () => {
    const t = setup([say(answerWith([{ layoverId: 'L1', items: [stop('lay-0'), stop('trip-1')] }]))]);
    const body = await ok(t);
    expect(t.nearbyCalls).toHaveLength(2);
    const wide = t.nearbyCalls.find((c) => c.body.locationRestriction.circle.radius === 40_000)!;
    expect(wide.mask).toBe(PLAN_NEARBY_FIELD_MASK);
    expect(wide.body.locationRestriction.circle.center).toEqual({ latitude: PEK.latitude, longitude: PEK.longitude });
    expect(wide.body.includedTypes).toEqual(placeTypesFor(['museums', 'local_cuisine']));

    expect(t.sent().cities.map((c) => c.cityId)).toEqual(['CGK']);
    expect(t.sent().candidates.some((c) => c.placeId.startsWith('lay'))).toBe(false);
    expect(t.sent().layovers).toHaveLength(1);
    expect(t.sent().layovers![0]).toMatchObject({ layoverId: 'L1', city: 'Beijing', windowStart: '2026-12-01 07:00', windowEnd: '2026-12-01 15:00' });
    expect(t.sent().layovers![0]!.candidates).toHaveLength(15);
    expect(t.seen.systemInstruction).toMatch(/layover/i);

    expect(body.plan.days[0]!.layovers).toEqual([
      { airportIata: 'PEK', direction: 'outbound', start: '2026-11-30T23:00:00.000Z', end: '2026-12-01T07:00:00.000Z', items: [{ placeId: 'lay-0', reason: 'Nice.', forPeople: ['owner'], match: { group: 'culture', count: 1, total: 2 } }] },
    ]);
    expect(t.seen.saved).toEqual(body.plan);
    expect(body.places.map((p) => p.placeId).sort()).toEqual(['lay-0', 'trip-0']);
  });

  it('empties a layover reason that names a layover place', async () => {
    const t = setup([say(answerWith([{ layoverId: 'L1', items: [{ ...stop('lay-0'), reason: 'Stop at Name lay-3.' }] }]))]);
    const body = await ok(t);
    expect(body.plan.days[0]!.layovers![0]!.items).toEqual([expect.objectContaining({ placeId: 'lay-0', reason: '' })]);
  });

  it('saves a return layover on the last day', async () => {
    const body = await ok(setup([say(answerWith([{ layoverId: 'L2', items: [stop('lay-1')] }]))], {}, [...OUT, ...BACK]));
    expect(body.plan.days.map((d) => d.layovers?.[0]?.airportIata)).toEqual([undefined, undefined, 'DOH']);
    expect(body.plan.days[2]!.layovers![0]!.direction).toBe('return');
  });

  it('search_places takes L1: airport coordinates, 40 km box and distance filter', async () => {
    const t = setup([askL1(), say(answerWith([{ layoverId: 'L1', items: [stop('tool-far'), stop('tool-near')] }]))]);
    const body = await ok(t);
    expect(JSON.stringify(t.seen.toolInputs[0]!.tools)).toContain('"enum":["CGK","L1"]');
    expect(JSON.stringify(t.seen.toolInputs[0]!.responseJsonSchema)).toContain('"cityId":{"type":"string","enum":["CGK"]}');
    expect(t.textBodies).toEqual([
      buildTextSearchBody({ latitude: PEK.latitude, longitude: PEK.longitude, query: 'imperial palace', locale: 'en', radiusMeters: 40_000 }),
    ]);
    expect(body.plan.days[0]!.layovers![0]!.items.map((i) => i.placeId)).toEqual(['tool-near']);
    expect(body.places.map((p) => p.placeId)).toContain('tool-near');
  });

  it('a failed layover search leaves the layover without candidates and the plan intact', async () => {
    const t = setup([askL1(), say(answerWith([{ layoverId: 'L1', items: [stop('tool-near')] }]))], {
      nearbySearch: async (raw) => {
        if (NearbySchema.parse(raw).locationRestriction.circle.radius === 40_000) throw new Error('secret detail');
        return { places: [place('trip-0')] };
      },
    });
    const body = await ok(t);
    expect(t.sent().layovers![0]!.candidates).toEqual([]);
    expect(body.plan.days[0]!.layovers).toHaveLength(1);
    expect((console.warn as jest.Mock).mock.calls).toEqual([['layover_search_failed']]);
    expect(t.calls).not.toContain('refundQuota');
  });

  it.each([['missing', undefined], ['null', null], ['junk', [{ layoverId: 'L7' }, 3]]])(
    '%s layovers from the model do not fail the plan',
    async (_name, layovers) => {
      const body = await ok(setup([say(answerWith(layovers))]));
      expect(body.plan.days.every((d) => d.layovers === undefined)).toBe(true);
    },
  );

  it('a trip day cannot be planned in a layover city', async () => {
    const t = setup([say(answerWith([]).replaceAll('"CGK"', '"L1"'))]);
    expect((await handleGenerateTripPlan(req(), t.ports)).status).toBe(502);
  });

  it('a short layover adds no search, no data, no rules and no tool id', async () => {
    const short = [OUT[0]!, { ...OUT[1]!, departAt: '2026-12-01T05:59:00Z' }];
    const t = setup([askL1(), say(answerWith([{ layoverId: 'L1', items: [stop('trip-1')] }]))], {}, short);
    const body = await ok(t);
    expect(t.nearbyCalls).toHaveLength(1);
    expect(t.sent().layovers).toBeUndefined();
    expect(t.seen.systemInstruction).not.toMatch(/layover/i);
    expect(t.textBodies).toEqual([]);
    expect(body.plan.days[0]!.layovers).toBeUndefined();
  });

  it('counts the layover searches inside the Places cap', async () => {
    let places = 0;
    const t = setup([say('{}')], {
      loadTrip: async () => ({
        ...TRIP, destination: 'CGK', startDate: '2026-12-01', endDate: '2026-12-25', segments: [...OUT, ...BACK],
        ownerInterests: ['nightlife', 'museums', 'local_cuisine', 'beaches', 'shopping'],
      }),
      citySearch: async () => (places++, cityJakarta),
    });
    const before = () => places + t.nearbyCalls.length;
    await handleGenerateTripPlan(req({ body: { ...BODY, scope: { kind: 'nearby', radiusKm: 300 } } }), t.ports);
    expect(t.nearbyCalls.filter((c) => c.body.locationRestriction.circle.radius === 40_000)).toHaveLength(2);
    expect(before()).toBeLessThanOrEqual(MAX_PLACES_CALLS_PER_PLAN);
  });

  it('logs no layover names or ids', async () => {
    await ok(setup([askL1(), say(answerWith([{ layoverId: 'L1', items: [stop('lay-0')] }]))]));
    const logged = JSON.stringify((['error', 'warn', 'info', 'log'] as const).flatMap((m) => (console[m] as jest.Mock).mock.calls));
    expect(logged).not.toMatch(/Beijing|PEK|lay-|imperial/);
  });
});
