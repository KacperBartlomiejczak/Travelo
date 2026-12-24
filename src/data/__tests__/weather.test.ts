import { fetchWeather, WeatherFetchError } from '@/data/weather';
import type { WeatherRequest } from '@/schemas';
import { fakeSupabase } from '@/test/fake-supabase';

const { FunctionsFetchError, FunctionsHttpError, FunctionsRelayError } = jest.requireActual('@supabase/supabase-js');

const REQUEST: WeatherRequest = { airport: 'NRT', date: null };
const RESPONSE = {
  hours: [{ time: '2027-01-10T08:00:00+09:00', temperatureC: 4, feelsLikeC: 1, condition: 'clear', isDaytime: true, rainChance: 10 }],
  fetchedAt: '2027-01-10T08:05:00+09:00',
};

function setup() {
  const supabase = fakeSupabase();
  return { supabase, fetch: (request: WeatherRequest = REQUEST) => fetchWeather(request, { supabase: supabase.client }) };
}

const kindOf = async (promise: Promise<unknown>) => {
  const error = await promise.then(
    () => null,
    (failure: unknown) => failure,
  );
  expect(error).toBeInstanceOf(WeatherFetchError);
  return (error as WeatherFetchError).kind;
};

describe('fetchWeather (home-weather step 3)', () => {
  it('invokes weather with the validated request and returns the validated response', async () => {
    const { supabase, fetch } = setup();
    supabase.invoke.mockResolvedValueOnce({ data: RESPONSE, error: null });
    await expect(fetch()).resolves.toEqual(RESPONSE);
    expect(supabase.invoke.mock.calls).toEqual([['weather', { body: REQUEST }]]);
  });

  it('an invalid request fails before any call', async () => {
    const { supabase, fetch } = setup();
    expect(await kindOf(fetch({ airport: 'nrt', date: null }))).toBe('failed');
    expect(supabase.invoke).not.toHaveBeenCalled();
  });

  it('a response of the wrong shape is "failed"', async () => {
    const { supabase, fetch } = setup();
    supabase.invoke.mockResolvedValueOnce({ data: { hours: [], fetchedAt: RESPONSE.fetchedAt }, error: null });
    expect(await kindOf(fetch())).toBe('failed');
  });

  it('429 limit_reached', async () => {
    const { supabase, fetch } = setup();
    supabase.invoke.mockResolvedValueOnce({ data: null, error: new FunctionsHttpError({ status: 429, json: async () => ({ error: 'limit_reached' }) }) });
    expect(await kindOf(fetch())).toBe('limit_reached');
  });

  it('401 unauthorized', async () => {
    const { supabase, fetch } = setup();
    supabase.invoke.mockResolvedValueOnce({ data: null, error: new FunctionsHttpError({ status: 401, json: async () => ({ error: 'unauthorized' }) }) });
    expect(await kindOf(fetch())).toBe('unauthorized');
  });

  it('429 with another body code is "failed"', async () => {
    const { supabase, fetch } = setup();
    supabase.invoke.mockResolvedValueOnce({ data: null, error: new FunctionsHttpError({ status: 429, json: async () => ({ error: 'upstream_failed' }) }) });
    expect(await kindOf(fetch())).toBe('failed');
  });

  it('body code unauthorized on a non-401 status is "unauthorized"', async () => {
    const { supabase, fetch } = setup();
    supabase.invoke.mockResolvedValueOnce({ data: null, error: new FunctionsHttpError({ status: 403, json: async () => ({ error: 'unauthorized' }) }) });
    expect(await kindOf(fetch())).toBe('unauthorized');
  });

  it('no answer at all is "offline"', async () => {
    const { supabase, fetch } = setup();
    supabase.invoke.mockResolvedValueOnce({ data: null, error: new FunctionsFetchError(new Error('Network request failed')) });
    expect(await kindOf(fetch())).toBe('offline');
  });

  it.each([
    ['502 upstream_failed', new FunctionsHttpError({ status: 502, json: async () => ({ error: 'upstream_failed' }) })],
    ['an unreadable error body', new FunctionsHttpError({ status: 429, json: async () => Promise.reject(new Error('not json')) })],
    ['a relay error', new FunctionsRelayError({ status: 502 })],
  ])('%s is "failed"', async (_name, error) => {
    const { supabase, fetch } = setup();
    supabase.invoke.mockResolvedValueOnce({ data: null, error });
    expect(await kindOf(fetch())).toBe('failed');
  });
});
