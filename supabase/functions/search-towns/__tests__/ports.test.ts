import type { SupabaseClient } from '@supabase/supabase-js';
import { buildTownSearchBody } from '../../../../src/lib/town-search';
import { createPorts } from '../ports';

const env = { placesApiKey: 'places-key', revenueCatSecretKey: 'rc-secret' };
const ok = (json: unknown) => ({ ok: true, status: 200, json: async () => json }) as Response;
const bad = (status: number) => ({ ok: false, status, json: async () => ({}) }) as Response;
const BODY = buildTownSearchBody({ query: 'Sintra-secret', latitude: 38.77, longitude: -9.13, locale: 'en' });

function setup(response: Response) {
  const fetchMock = jest.fn(async (_url: string, _init?: RequestInit) => response);
  const ports = createPorts({ admin: {} as SupabaseClient, fetch: fetchMock as unknown as typeof fetch, airports: [], env });
  return { ports, fetchMock };
}
const withAdmin = (admin: unknown) => createPorts({ admin: admin as SupabaseClient, fetch, airports: [], env });

/** A fake `from('trips').select(..).eq(..).maybeSingle()` chain recording its calls. */
function tripsAdmin(result: { data: unknown; error: unknown }) {
  const calls: unknown[][] = [];
  const chain = {
    select: (...args: unknown[]) => (calls.push(['select', ...args]), chain),
    eq: (...args: unknown[]) => (calls.push(['eq', ...args]), chain),
    maybeSingle: async () => result,
  };
  return { admin: { from: (table: string) => (calls.push(['from', table]), chain) }, calls };
}

describe('search-towns ports', () => {
  it('authenticates via the admin client', async () => {
    const ports = withAdmin({ auth: { getUser: async () => ({ data: { user: { id: 'u' } }, error: null }) } });
    expect(await ports.authenticate('t')).toEqual({ kind: 'user', id: 'u' });
  });

  it.each([401, 403])('maps %i to invalid', async (status) => {
    const ports = withAdmin({ auth: { getUser: async () => ({ data: { user: null }, error: { status } }) } });
    expect(await ports.authenticate('t')).toEqual({ kind: 'invalid' });
  });

  it('throws on other auth failures', async () => {
    const ports = withAdmin({ auth: { getUser: async () => ({ data: { user: null }, error: { status: 500 } }) } });
    await expect(ports.authenticate('t')).rejects.toBeDefined();
  });

  it('exposes the airports', () => {
    expect(createPorts({ admin: {} as SupabaseClient, fetch, airports: [], env }).airports).toEqual([]);
  });

  it('loadTrip selects only owner_id,destination of that trip', async () => {
    const { admin, calls } = tripsAdmin({ data: { owner_id: 'u1', destination: 'LIS' }, error: null });
    expect(await withAdmin(admin).loadTrip('t1')).toEqual({ ownerId: 'u1', destination: 'LIS' });
    expect(calls).toEqual([
      ['from', 'trips'],
      ['select', 'owner_id,destination'],
      ['eq', 'id', 't1'],
    ]);
  });

  it('loadTrip returns null for a missing trip, throws on an error or a malformed row', async () => {
    expect(await withAdmin(tripsAdmin({ data: null, error: null }).admin).loadTrip('t1')).toBeNull();
    await expect(withAdmin(tripsAdmin({ data: null, error: new Error('db') }).admin).loadTrip('t1')).rejects.toThrow('db');
    await expect(withAdmin(tripsAdmin({ data: { owner_id: 1 }, error: null }).admin).loadTrip('t1')).rejects.toThrow();
  });

  it('consumes the town_search quota via rpc', async () => {
    const rpc = jest.fn(async () => ({ data: 99, error: null }));
    expect(await withAdmin({ rpc }).consumeQuota('u1', 100)).toBe(99);
    expect(rpc).toHaveBeenCalledWith('consume_ai_quota', { p_user_id: 'u1', p_limit: 100, p_kind: 'town_search' });
    expect(await withAdmin({ rpc: async () => ({ data: null, error: null }) }).consumeQuota('u1', 100)).toBeNull();
    await expect(withAdmin({ rpc: async () => ({ data: null, error: new Error('db') }) }).consumeQuota('u1', 100)).rejects.toThrow('db');
  });

  it('isPro asks RevenueCat with the given secret when the trip is not unlocked', async () => {
    const fetchMock = jest.fn(async (_url: string, _init?: RequestInit) => ok({ subscriber: { entitlements: { travelo_pro: { expires_date: null } } } }));
    const { admin, calls } = tripsAdmin({ data: null, error: null });
    const ports = createPorts({ admin: admin as unknown as SupabaseClient, fetch: fetchMock as unknown as typeof fetch, airports: [], env });
    expect(await ports.isPro('u1', 't1')).toBe(true);
    expect(calls).toEqual([['from', 'trip_unlocks'], ['select', 'trip_id'], ['eq', 'trip_id', 't1']]);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.revenuecat.com/v1/subscribers/u1');
    expect(init?.headers).toEqual({ Authorization: 'Bearer rc-secret' });
  });

  it('isPro is true for an unlocked trip without asking RevenueCat', async () => {
    const fetchMock = jest.fn(async () => bad(500));
    const { admin } = tripsAdmin({ data: { trip_id: 't1' }, error: null });
    const ports = createPorts({ admin: admin as unknown as SupabaseClient, fetch: fetchMock as unknown as typeof fetch, airports: [], env });
    expect(await ports.isPro('u1', 't1')).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('POSTs places:autocomplete with the key and field mask in headers and the body as JSON', async () => {
    const answer = { suggestions: [] };
    const { ports, fetchMock } = setup(ok(answer));
    expect(await ports.autocomplete(BODY)).toEqual(answer);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://places.googleapis.com/v1/places:autocomplete');
    expect(url).not.toContain('places-key');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual({
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': 'places-key',
      'X-Goog-FieldMask':
        'suggestions.placePrediction.placeId,suggestions.placePrediction.structuredFormat.mainText.text,suggestions.placePrediction.structuredFormat.secondaryText.text,suggestions.placePrediction.distanceMeters',
    });
    expect(JSON.parse(String(init?.body))).toEqual(BODY);
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('autocomplete has a 5 s timeout', async () => {
    const timeout = jest.spyOn(AbortSignal, 'timeout');
    await setup(ok({})).ports.autocomplete(BODY);
    expect(timeout).toHaveBeenCalledWith(5_000);
    timeout.mockRestore();
  });

  it.each([400, 403, 429, 503])('autocomplete throws on %i without the key or the query', async (status) => {
    const logs: unknown[] = [];
    for (const level of ['log', 'warn', 'error', 'info'] as const) {
      jest.spyOn(console, level).mockImplementation((...args) => void logs.push(args));
    }
    const err = await setup(bad(status)).ports.autocomplete(BODY).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    const text = `${String((err as Error).message)} ${JSON.stringify(logs)}`;
    expect(text).toContain(String(status));
    expect(text).not.toContain('places-key');
    expect(text).not.toContain('Sintra-secret');
    jest.restoreAllMocks();
  });
});
