import { searchTowns } from '@/data/town-search';
import { TripPlanCallError } from '@/data/trip-plan';
import type { TownSearchRequest } from '@/schemas';
import { fakeSupabase } from '@/test/fake-supabase';

const { FunctionsFetchError, FunctionsHttpError } = jest.requireActual('@supabase/supabase-js');

const TRIP_ID = '9d3c1b2a-0f4e-4d5c-8b6a-7e8f9a0b1c2d';
const REQUEST: TownSearchRequest = { tripId: TRIP_ID, query: 'Sintra', locale: 'pl' };
const TOWNS = [
  { placeId: 't1', name: 'Sintra', region: 'Lisbon District' },
  { placeId: 't2', name: 'Sines', region: null },
];

const kindOf = async (promise: Promise<unknown>) => {
  const error = await promise.then(
    () => null,
    (failure: unknown) => failure,
  );
  expect(error).toBeInstanceOf(TripPlanCallError);
  return (error as TripPlanCallError).kind;
};
const httpError = (status: number, error: string) => new FunctionsHttpError({ status, json: async () => ({ error }) });

describe('searchTowns', () => {
  it('invokes search-towns with the trimmed request and returns the towns', async () => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: { towns: TOWNS }, error: null });
    await expect(searchTowns(s.client, { ...REQUEST, query: '  Sintra ' })).resolves.toEqual(TOWNS);
    expect(s.invoke.mock.calls).toEqual([['search-towns', { body: REQUEST }]]);
  });

  it('an empty answer is an empty list', async () => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: { towns: [] }, error: null });
    await expect(searchTowns(s.client, REQUEST)).resolves.toEqual([]);
  });

  it.each([
    ['too short', { ...REQUEST, query: ' ab ' }],
    ['too long', { ...REQUEST, query: 'a'.repeat(61) }],
    ['bad trip id', { ...REQUEST, tripId: 'nope' }],
  ])('an invalid request (%s) fails before any call', async (_label, request) => {
    const s = fakeSupabase();
    expect(await kindOf(searchTowns(s.client, request as TownSearchRequest))).toBe('failed');
    expect(s.invoke).not.toHaveBeenCalled();
  });

  it('an answer of the wrong shape is "failed"', async () => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: { towns: [{ placeId: '' }] }, error: null });
    expect(await kindOf(searchTowns(s.client, REQUEST))).toBe('failed');
  });

  it('more suggestions than allowed is "failed"', async () => {
    const s = fakeSupabase();
    const many = Array.from({ length: 6 }, (_, i) => ({ placeId: `t${i}`, name: `Town ${i}`, region: null }));
    s.invoke.mockResolvedValueOnce({ data: { towns: many }, error: null });
    expect(await kindOf(searchTowns(s.client, REQUEST))).toBe('failed');
  });

  it.each([
    [429, 'limit_reached', 'limit_reached'],
    [403, 'pro_required', 'pro_required'],
    [403, 'forbidden', 'forbidden'],
    [401, 'unauthorized', 'unauthorized'],
    [502, 'upstream_failed', 'failed'],
    [400, 'invalid_input', 'failed'],
  ])('HTTP %i %s becomes "%s"', async (status, code, kind) => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: null, error: httpError(status, code) });
    expect(await kindOf(searchTowns(s.client, REQUEST))).toBe(kind);
  });

  it('no network is "offline"', async () => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: null, error: new FunctionsFetchError(new TypeError('Network request failed')) });
    expect(await kindOf(searchTowns(s.client, REQUEST))).toBe('offline');
  });
});
