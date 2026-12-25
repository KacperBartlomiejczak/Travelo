import { fetchTripUnlocked, unlockTrip } from '@/data/trip-unlock';
import { TripPlanCallError } from '@/data/trip-plan';
import { fakeSupabase } from '@/test/fake-supabase';

const { FunctionsFetchError, FunctionsHttpError } = jest.requireActual('@supabase/supabase-js');

const TRIP_ID = '9d3c1b2a-0f4e-4d5c-8b6a-7e8f9a0b1c2d';

const kindOf = async (promise: Promise<unknown>) => {
  const error = await promise.then(
    () => null,
    (failure: unknown) => failure,
  );
  expect(error).toBeInstanceOf(TripPlanCallError);
  return (error as TripPlanCallError).kind;
};
const httpError = (status: number, error: string) => new FunctionsHttpError({ status, json: async () => ({ error }) });

describe('fetchTripUnlocked', () => {
  it('reads trip_unlocks by trip_id; a row is true', async () => {
    const s = fakeSupabase();
    s.respond('trip_unlocks', { data: { trip_id: TRIP_ID } });
    await expect(fetchTripUnlocked(s.client, TRIP_ID)).resolves.toBe(true);
    expect(s.queries).toHaveLength(1);
    expect(s.queries[0]?.table).toBe('trip_unlocks');
    expect(s.queries[0]?.ops).toEqual([
      ['select', ['trip_id']],
      ['eq', ['trip_id', TRIP_ID]],
      ['maybeSingle', []],
    ]);
  });

  it('no row is false', async () => {
    const s = fakeSupabase();
    s.respond('trip_unlocks', { data: null });
    await expect(fetchTripUnlocked(s.client, TRIP_ID)).resolves.toBe(false);
  });

  it('gives the read the caller signal and leaves retries to the caller', async () => {
    const s = fakeSupabase();
    const { signal } = new AbortController();
    await expect(fetchTripUnlocked(s.client, TRIP_ID, signal)).resolves.toBe(false);
    expect(s.queries[0]?.ops).toContainEqual(['abortSignal', [signal]]);
    expect(s.queries[0]?.ops).toContainEqual(['retry', [false]]);
  });

  it('no network (status 0) is "offline"', async () => {
    const s = fakeSupabase();
    s.respond('trip_unlocks', { error: { message: 'TypeError: Network request failed' }, status: 0 });
    expect(await kindOf(fetchTripUnlocked(s.client, TRIP_ID))).toBe('offline');
  });

  it('any other error is "failed"', async () => {
    const s = fakeSupabase();
    s.respond('trip_unlocks', { error: { message: 'boom', code: '42501' }, status: 403 });
    expect(await kindOf(fetchTripUnlocked(s.client, TRIP_ID))).toBe('failed');
  });
});

describe('unlockTrip', () => {
  it.each([['unlocked'], ['already_unlocked'], ['no_purchase']] as const)('invokes unlock-trip with the trip id and returns "%s"', async (status) => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: { status }, error: null });
    await expect(unlockTrip(s.client, TRIP_ID)).resolves.toBe(status);
    expect(s.invoke.mock.calls).toEqual([['unlock-trip', { body: { tripId: TRIP_ID } }]]);
  });

  it('an invalid trip id fails before any call', async () => {
    const s = fakeSupabase();
    expect(await kindOf(unlockTrip(s.client, 'nope'))).toBe('failed');
    expect(s.invoke).not.toHaveBeenCalled();
  });

  it.each([[{ status: 'paid' }], [{}], [null]])('an answer of the wrong shape (%j) is "failed"', async (data) => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data, error: null });
    expect(await kindOf(unlockTrip(s.client, TRIP_ID))).toBe('failed');
  });

  it.each([
    [401, 'unauthorized', 'unauthorized'],
    [403, 'forbidden', 'forbidden'],
    [503, 'upstream_failed', 'failed'],
    [400, 'invalid_input', 'failed'],
  ])('HTTP %i %s becomes "%s"', async (status, code, kind) => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: null, error: httpError(status, code) });
    expect(await kindOf(unlockTrip(s.client, TRIP_ID))).toBe(kind);
  });

  it('no network is "offline"', async () => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: null, error: new FunctionsFetchError(new TypeError('Network request failed')) });
    expect(await kindOf(unlockTrip(s.client, TRIP_ID))).toBe('offline');
  });
});
