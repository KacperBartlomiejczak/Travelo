import type { Airport } from '../../../../src/schemas/airport';
import { TOWN_SEARCHES_PER_DAY, TownSearchResponseSchema } from '../../../../src/schemas/town';
import { handleSearchTowns, type SearchTownsPorts } from '../handler';

const TRIP_ID = '11111111-1111-4111-8111-111111111111';
const QUERY = 'Sintra-secret-query';
const LIS: Airport = {
  iata: 'LIS',
  name: 'Lisbon Airport',
  city: 'Lisbon',
  countryCode: 'PT',
  timezone: 'Europe/Lisbon',
  currency: 'EUR',
  large: true,
  latitude: 38.77,
  longitude: -9.13,
};
const GOOGLE = {
  suggestions: [
    { placePrediction: { placeId: 'p1', structuredFormat: { mainText: { text: 'Sintra' }, secondaryText: { text: 'Portugal' } }, distanceMeters: 20_000 } },
  ],
};

function makePorts(overrides: Partial<SearchTownsPorts> = {}) {
  const calls: string[] = [];
  const bodies: unknown[] = [];
  const proArgs: [string, string][] = [];
  const ports: SearchTownsPorts = {
    airports: [LIS],
    authenticate: async () => {
      calls.push('authenticate');
      return { kind: 'user', id: 'u1' };
    },
    loadTrip: async (tripId) => {
      calls.push(`loadTrip:${tripId}`);
      return { ownerId: 'u1', destination: 'LIS' };
    },
    isPro: async (ownerId, tripId) => {
      calls.push('isPro');
      proArgs.push([ownerId, tripId]);
      return true;
    },
    consumeQuota: async (_userId, limit) => {
      calls.push(`consume:${limit}`);
      return 99;
    },
    autocomplete: async (body) => {
      calls.push('autocomplete');
      bodies.push(body);
      return GOOGLE;
    },
    ...overrides,
  };
  return { ports, calls, bodies, proArgs };
}

const req = (body: unknown = { tripId: TRIP_ID, query: `  ${QUERY}  `, locale: 'pl' }, over: Partial<Parameters<typeof handleSearchTowns>[0]> = {}) => ({
  method: 'POST',
  authorization: 'Bearer jwt',
  body,
  ...over,
});

const fail = (error: string) => async () => {
  throw new Error(error);
};

describe('handleSearchTowns', () => {
  afterEach(() => jest.restoreAllMocks());

  it('rejects non-POST with 405', async () => {
    const { ports, calls } = makePorts();
    expect(await handleSearchTowns(req(undefined, { method: 'GET' }), ports)).toEqual({ status: 405, body: { error: 'invalid_input' } });
    expect(calls).toEqual([]);
  });

  it.each([null, '', 'Basic x', 'Bearer'])('401 for authorization %p', async (authorization) => {
    const { ports, calls } = makePorts();
    expect(await handleSearchTowns(req(undefined, { authorization }), ports)).toEqual({ status: 401, body: { error: 'unauthorized' } });
    expect(calls).toEqual([]);
  });

  it('401 for an invalid jwt', async () => {
    const { ports, calls } = makePorts({ authenticate: async () => ({ kind: 'invalid' }) });
    expect(await handleSearchTowns(req(), ports)).toEqual({ status: 401, body: { error: 'unauthorized' } });
    expect(calls).toEqual([]);
  });

  it('500 upstream_failed when authenticate throws', async () => {
    const { ports, calls } = makePorts({ authenticate: fail('down') });
    expect(await handleSearchTowns(req(), ports)).toEqual({ status: 500, body: { error: 'upstream_failed' } });
    expect(calls).not.toContain('autocomplete');
  });

  it.each([
    ['no body', null],
    ['too short', { tripId: TRIP_ID, query: ' ab ', locale: 'pl' }],
    ['too long', { tripId: TRIP_ID, query: 'x'.repeat(61), locale: 'pl' }],
    ['bad trip id', { tripId: 'nope', query: 'Sintra', locale: 'pl' }],
    ['bad locale', { tripId: TRIP_ID, query: 'Sintra', locale: 'de' }],
  ])('400 invalid_input: %s', async (_name, body) => {
    const { ports, calls } = makePorts();
    expect(await handleSearchTowns(req(body), ports)).toEqual({ status: 400, body: { error: 'invalid_input' } });
    expect(calls).toEqual(['authenticate']);
  });

  it.each([
    ['a missing trip', async () => null],
    ["someone else's trip", async () => ({ ownerId: 'u2', destination: 'LIS' })],
  ])('403 forbidden for %s, without the PRO check, quota or Google', async (_name, loadTrip) => {
    const { ports, calls } = makePorts({ loadTrip });
    expect(await handleSearchTowns(req(), ports)).toEqual({ status: 403, body: { error: 'forbidden' } });
    expect(calls).toEqual(['authenticate']);
  });

  it('500 upstream_failed when loading the trip throws', async () => {
    const { ports, calls } = makePorts({ loadTrip: fail('db') });
    expect(await handleSearchTowns(req(), ports)).toEqual({ status: 500, body: { error: 'upstream_failed' } });
    expect(calls).toEqual(['authenticate']);
  });

  it('403 pro_required without spending quota', async () => {
    const { ports, calls } = makePorts({ isPro: async () => false });
    expect(await handleSearchTowns(req(), ports)).toEqual({ status: 403, body: { error: 'pro_required' } });
    expect(calls).toEqual(['authenticate', `loadTrip:${TRIP_ID}`]);
  });

  it('the PRO check gets the organizer and the requested trip', async () => {
    const { ports, proArgs } = makePorts();
    await handleSearchTowns(req(), ports);
    expect(proArgs).toEqual([['u1', TRIP_ID]]);
  });

  it('503 upstream_failed when the PRO check fails', async () => {
    const { ports, calls } = makePorts({ isPro: fail('revenuecat') });
    expect(await handleSearchTowns(req(), ports)).toEqual({ status: 503, body: { error: 'upstream_failed' } });
    expect(calls).toEqual(['authenticate', `loadTrip:${TRIP_ID}`]);
  });

  it('502 upstream_failed when the destination airport is unknown', async () => {
    const { ports, calls } = makePorts({ loadTrip: async () => ({ ownerId: 'u1', destination: 'ZZZ' }) });
    expect(await handleSearchTowns(req(), ports)).toEqual({ status: 502, body: { error: 'upstream_failed' } });
    expect(calls).not.toContain('autocomplete');
    expect(calls.some((c) => c.startsWith('consume'))).toBe(false);
  });

  it('500 upstream_failed when the quota check fails', async () => {
    const { ports, calls } = makePorts({ consumeQuota: fail('rpc') });
    expect(await handleSearchTowns(req(), ports)).toEqual({ status: 500, body: { error: 'upstream_failed' } });
    expect(calls).not.toContain('autocomplete');
  });

  it('429 limit_reached when the quota is used up', async () => {
    const { ports, calls } = makePorts({ consumeQuota: async () => null });
    expect(await handleSearchTowns(req(), ports)).toEqual({ status: 429, body: { error: 'limit_reached' } });
    expect(calls).not.toContain('autocomplete');
  });

  it.each([
    ['Google fails', { autocomplete: fail('google 500') }],
    ['Google answers a wrong shape', { autocomplete: async () => ({ suggestions: 'nope' }) }],
  ])('502 upstream_failed when %s', async (_name, over: Partial<SearchTownsPorts>) => {
    const { ports } = makePorts(over);
    expect(await handleSearchTowns(req(), ports)).toEqual({ status: 502, body: { error: 'upstream_failed' } });
  });

  it('200 with the towns, after 100 quota, sending the trimmed query from the destination airport', async () => {
    const { ports, calls, bodies } = makePorts();
    const res = await handleSearchTowns(req(), ports);
    expect(res.status).toBe(200);
    expect(TownSearchResponseSchema.parse(res.body)).toEqual({ towns: [{ placeId: 'p1', name: 'Sintra', region: 'Portugal' }] });
    expect(TOWN_SEARCHES_PER_DAY).toBe(100);
    expect(calls).toEqual(['authenticate', `loadTrip:${TRIP_ID}`, 'isPro', 'consume:100', 'autocomplete']);
    expect(bodies[0]).toMatchObject({ input: QUERY, languageCode: 'pl', origin: { latitude: 38.77, longitude: -9.13 } });
  });

  it('an empty Google answer is a 200 with no towns', async () => {
    const { ports } = makePorts({ autocomplete: async () => ({}) });
    expect(await handleSearchTowns(req(), ports)).toEqual({ status: 200, body: { towns: [] } });
  });

  it('never logs the query, on success or on any failure', async () => {
    const logs: unknown[] = [];
    for (const level of ['log', 'warn', 'error', 'info'] as const) {
      jest.spyOn(console, level).mockImplementation((...args) => void logs.push(args));
    }
    const overrides: Partial<SearchTownsPorts>[] = [
      {},
      { autocomplete: fail(QUERY) },
      { autocomplete: async () => ({ suggestions: QUERY }) },
      { consumeQuota: fail('rpc') },
      { isPro: fail('rc') },
    ];
    for (const over of overrides) await handleSearchTowns(req(), makePorts(over).ports);
    expect(JSON.stringify(logs)).not.toContain(QUERY);
  });
});
