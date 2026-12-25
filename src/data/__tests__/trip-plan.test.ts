import { applyDayReplan, fetchPlaceDetails, fetchTripPlan, generateTripPlan, proposeDayReplan, TripPlanCallError, TripPlanPlaceUnavailableError, TripPlanTimeoutError, TripPlanTownUnavailableError } from '@/data/trip-plan';
import type { GenerateTripPlanRequest, ReplanDayApply, ReplanDayPropose } from '@/schemas';
import { fakeSupabase, NETWORK_FAILURE } from '@/test/fake-supabase';

const { FunctionsFetchError, FunctionsHttpError } = jest.requireActual('@supabase/supabase-js');

const TRIP_ID = '9d3c1b2a-0f4e-4d5c-8b6a-7e8f9a0b1c2d';
const REQUEST: GenerateTripPlanRequest = { tripId: TRIP_ID, scope: { kind: 'city_only' }, extraCities: [], preferences: [], locale: 'en' };
const PLAN = {
  tripId: TRIP_ID,
  days: [{ date: '2026-12-01', cityIata: 'LIS', items: [{ placeId: 'p1', slot: 'morning', reason: 'Nice', forPeople: ['owner'] }] }],
  model: 'gemini-x',
  createdAt: '2026-11-01T10:00:00+00:00',
};
const place = (id: string) => ({ placeId: id, name: `Name ${id}`, address: null, googleMapsUri: `https://maps.google.com/?cid=${id}`, websiteUri: null, location: null });

const kindOf = async (promise: Promise<unknown>) => {
  const error = await promise.then(
    () => null,
    (failure: unknown) => failure,
  );
  expect(error).toBeInstanceOf(TripPlanCallError);
  return (error as TripPlanCallError).kind;
};
const httpError = (status: number, error: string) => new FunctionsHttpError({ status, json: async () => ({ error }) });

describe('generateTripPlan', () => {
  it('invokes generate-trip-plan with the validated request and returns the validated response', async () => {
    const s = fakeSupabase();
    const response = { plan: PLAN, places: [place('p1')], remainingToday: 2 };
    s.invoke.mockResolvedValueOnce({ data: response, error: null });
    await expect(generateTripPlan(s.client, REQUEST)).resolves.toEqual(response);
    expect(s.invoke.mock.calls).toEqual([['generate-trip-plan', { body: { ...REQUEST, requiredPlaceIds: [], townPlaceIds: [] } }]]);
  });

  it('an invalid request fails before any call', async () => {
    const s = fakeSupabase();
    expect(await kindOf(generateTripPlan(s.client, { ...REQUEST, tripId: 'nope' }))).toBe('failed');
    expect(s.invoke).not.toHaveBeenCalled();
  });

  it('a response of the wrong shape is "failed"', async () => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: { plan: {}, places: [] }, error: null });
    expect(await kindOf(generateTripPlan(s.client, REQUEST))).toBe('failed');
  });

  it.each([
    [429, 'limit_reached', 'limit_reached'],
    [422, 'no_places', 'no_places'],
    [422, 'trip_too_long', 'trip_too_long'],
    [403, 'forbidden', 'forbidden'],
    [401, 'unauthorized', 'unauthorized'],
    [502, 'upstream_failed', 'failed'],
    [500, 'upstream_failed', 'failed'],
    [400, 'invalid_input', 'failed'],
  ])('HTTP %i %s becomes "%s"', async (status, code, kind) => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: null, error: httpError(status, code) });
    expect(await kindOf(generateTripPlan(s.client, REQUEST))).toBe(kind);
  });

  it('a 401 with an unreadable body is still unauthorized', async () => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: null, error: new FunctionsHttpError({ status: 401, json: async () => Promise.reject(new Error('x')) }) });
    expect(await kindOf(generateTripPlan(s.client, REQUEST))).toBe('unauthorized');
  });

  it('a network failure is "offline"', async () => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: null, error: new FunctionsFetchError(new TypeError('Network request failed')) });
    expect(await kindOf(generateTripPlan(s.client, REQUEST))).toBe('offline');
  });

  it('a timeout abort can be identified for recovery and still maps to "failed"', async () => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: null, error: new FunctionsFetchError(new DOMException('aborted', 'AbortError')) });
    const result = generateTripPlan(s.client, REQUEST);
    await expect(result).rejects.toBeInstanceOf(TripPlanTimeoutError);
    expect(await kindOf(result)).toBe('failed');
  });
});

describe('generateTripPlan with required places', () => {
  it('an unavailable place is its own error', async () => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: null, error: httpError(422, 'place_unavailable') });
    await expect(generateTripPlan(s.client, { ...REQUEST, requiredPlaceIds: ['p1'] })).rejects.toBeInstanceOf(TripPlanPlaceUnavailableError);
    expect(s.invoke.mock.calls[0]?.[1]).toEqual({ body: { ...REQUEST, requiredPlaceIds: ['p1'], townPlaceIds: [] } });
  });
});

describe('generateTripPlan with picked towns', () => {
  it('an unavailable town is its own error, "failed" to everyone else and not an unavailable place', async () => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: null, error: httpError(422, 'town_unavailable') });
    const error = await generateTripPlan(s.client, { ...REQUEST, townPlaceIds: ['t1'] }).catch((failure: unknown) => failure);
    expect(error).toBeInstanceOf(TripPlanTownUnavailableError);
    expect(error).toBeInstanceOf(TripPlanCallError);
    expect(error).not.toBeInstanceOf(TripPlanPlaceUnavailableError);
    expect((error as TripPlanCallError).kind).toBe('failed');
  });

  it('an unavailable place is not an unavailable town', async () => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: null, error: httpError(422, 'place_unavailable') });
    const error = await generateTripPlan(s.client, { ...REQUEST, requiredPlaceIds: ['p1'] }).catch((failure: unknown) => failure);
    expect(error).not.toBeInstanceOf(TripPlanTownUnavailableError);
  });
});

describe('fetchTripPlan', () => {
  it('reads trip_plans by trip_id and maps the row', async () => {
    const s = fakeSupabase();
    s.respond('trip_plans', { data: { trip_id: TRIP_ID, days: PLAN.days, model: PLAN.model, created_at: PLAN.createdAt } });
    await expect(fetchTripPlan(s.client, TRIP_ID)).resolves.toEqual(PLAN);
    expect(s.queries[0]?.table).toBe('trip_plans');
    expect(s.queries[0]?.ops).toContainEqual(['eq', ['trip_id', TRIP_ID]]);
  });

  it('gives a recovery read the caller signal and leaves retries to the caller', async () => {
    const s = fakeSupabase();
    const { signal } = new AbortController();
    await expect(fetchTripPlan(s.client, TRIP_ID, signal)).resolves.toBeNull();
    expect(s.queries[0]?.ops).toContainEqual(['abortSignal', [signal]]);
    expect(s.queries[0]?.ops).toContainEqual(['retry', [false]]);
  });

  it('reads the saved wizard settings, null for an old plan', async () => {
    const s = fakeSupabase();
    const row = { trip_id: TRIP_ID, days: PLAN.days, model: PLAN.model, created_at: PLAN.createdAt };
    const settings = { scope: { kind: 'city_only' }, extraCities: [], preferences: ['more_food'] };
    s.respond('trip_plans', { data: { ...row, settings } }, { data: { ...row, settings: null } });
    await expect(fetchTripPlan(s.client, TRIP_ID)).resolves.toMatchObject({ settings });
    await expect(fetchTripPlan(s.client, TRIP_ID)).resolves.toMatchObject({ settings: null });
    expect(s.queries[0]?.ops).toContainEqual(['select', ['trip_id, days, model, created_at, settings']]);
  });

  it('no row is null', async () => {
    const s = fakeSupabase();
    s.respond('trip_plans', { data: null });
    await expect(fetchTripPlan(s.client, TRIP_ID)).resolves.toBeNull();
  });

  it('bad jsonb is "failed"', async () => {
    const s = fakeSupabase();
    s.respond('trip_plans', { data: { trip_id: TRIP_ID, days: [{ nope: 1 }], model: 'm', created_at: PLAN.createdAt } });
    expect(await kindOf(fetchTripPlan(s.client, TRIP_ID))).toBe('failed');
  });

  it('no connection is "offline"; another error is "failed"', async () => {
    const s = fakeSupabase();
    s.respond('trip_plans', NETWORK_FAILURE, { error: { message: 'boom', code: '500' }, status: 500 });
    expect(await kindOf(fetchTripPlan(s.client, TRIP_ID))).toBe('offline');
    expect(await kindOf(fetchTripPlan(s.client, TRIP_ID))).toBe('failed');
  });
});

describe('fetchPlaceDetails', () => {
  it('invokes place-details and returns places by id', async () => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: { places: [place('a'), place('b')] }, error: null });
    await expect(fetchPlaceDetails(s.client, ['a', 'b'], 'pl')).resolves.toEqual({ a: place('a'), b: place('b') });
    expect(s.invoke.mock.calls).toEqual([['place-details', { body: { placeIds: ['a', 'b'], locale: 'pl' } }]]);
  });

  it('chunks 41 ids into 2 calls (40 + 1) and merges', async () => {
    const s = fakeSupabase();
    const ids = Array.from({ length: 41 }, (_, i) => `id${i}`);
    s.invoke.mockImplementation(async (_name, options) => ({
      data: { places: (options as { body: { placeIds: string[] } }).body.placeIds.map(place) },
      error: null,
    }));
    const result = await fetchPlaceDetails(s.client, ids, 'en');
    expect(s.invoke).toHaveBeenCalledTimes(2);
    expect(Object.keys(result)).toHaveLength(41);
  });

  it('no ids makes no call; duplicates are sent once', async () => {
    const s = fakeSupabase();
    await expect(fetchPlaceDetails(s.client, [], 'en')).resolves.toEqual({});
    expect(s.invoke).not.toHaveBeenCalled();
    s.invoke.mockResolvedValueOnce({ data: { places: [place('a')] }, error: null });
    await fetchPlaceDetails(s.client, ['a', 'a'], 'en');
    expect(s.invoke.mock.calls).toEqual([['place-details', { body: { placeIds: ['a'], locale: 'en' } }]]);
  });

  it('wrong response shape is "failed"; errors map to kinds', async () => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: { places: [{ placeId: 'a' }] }, error: null });
    expect(await kindOf(fetchPlaceDetails(s.client, ['a'], 'en'))).toBe('failed');
    s.invoke.mockResolvedValueOnce({ data: null, error: new FunctionsFetchError(new Error('x')) });
    expect(await kindOf(fetchPlaceDetails(s.client, ['a'], 'en'))).toBe('offline');
    s.invoke.mockResolvedValueOnce({ data: null, error: httpError(401, 'unauthorized') });
    expect(await kindOf(fetchPlaceDetails(s.client, ['a'], 'en'))).toBe('unauthorized');
    s.invoke.mockResolvedValueOnce({ data: null, error: httpError(403, 'forbidden') });
    expect(await kindOf(fetchPlaceDetails(s.client, ['a'], 'en'))).toBe('forbidden');
    s.invoke.mockResolvedValueOnce({ data: null, error: httpError(502, 'upstream_failed') });
    expect(await kindOf(fetchPlaceDetails(s.client, ['a'], 'en'))).toBe('failed');
  });

  it('429 limit_reached (daily place-details quota) is "limit_reached"', async () => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: null, error: httpError(429, 'limit_reached') });
    expect(await kindOf(fetchPlaceDetails(s.client, ['a'], 'en'))).toBe('limit_reached');
  });
});

describe('day replan', () => {
  const DRAFT_ID = '1b2c3d4e-5f60-4718-9a2b-3c4d5e6f7a8b';
  const PROPOSE: ReplanDayPropose = { action: 'propose', tripId: TRIP_ID, date: '2026-12-01', fromSlot: 'afternoon', reasons: ['rain'], locale: 'en' };
  const APPLY: ReplanDayApply = { action: 'apply', tripId: TRIP_ID, draftId: DRAFT_ID };
  const PROPOSAL = { draftId: DRAFT_ID, items: [{ placeId: 'p2', slot: 'afternoon', reason: 'Dry', forPeople: ['owner'] }], places: [place('p2')], remainingToday: 4 };

  it('propose invokes replan-day with the validated input and returns the validated response', async () => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: PROPOSAL, error: null });
    await expect(proposeDayReplan(s.client, PROPOSE)).resolves.toEqual(PROPOSAL);
    expect(s.invoke.mock.calls).toEqual([['replan-day', { body: PROPOSE }]]);
  });

  it('apply invokes replan-day with the validated input and returns the plan', async () => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: PLAN, error: null });
    await expect(applyDayReplan(s.client, APPLY)).resolves.toEqual(PLAN);
    expect(s.invoke.mock.calls).toEqual([['replan-day', { body: APPLY }]]);
  });

  it('invalid input fails before any call', async () => {
    const s = fakeSupabase();
    expect(await kindOf(proposeDayReplan(s.client, { ...PROPOSE, reasons: ['other'] }))).toBe('failed');
    expect(await kindOf(applyDayReplan(s.client, { ...APPLY, draftId: 'nope' }))).toBe('failed');
    expect(s.invoke).not.toHaveBeenCalled();
  });

  it('a response of the wrong shape is "failed"', async () => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: { ...PROPOSAL, items: [] }, error: null });
    s.invoke.mockResolvedValueOnce({ data: { tripId: TRIP_ID }, error: null });
    expect(await kindOf(proposeDayReplan(s.client, PROPOSE))).toBe('failed');
    expect(await kindOf(applyDayReplan(s.client, APPLY))).toBe('failed');
  });

  it.each([
    [403, 'pro_required', 'pro_required'],
    [403, 'forbidden', 'forbidden'],
    [429, 'limit_reached', 'limit_reached'],
    [422, 'no_places', 'no_places'],
    [404, 'not_found', 'not_found'],
    [401, 'unauthorized', 'unauthorized'],
    [503, 'upstream_failed', 'failed'],
  ])('HTTP %i %s becomes "%s"', async (status, code, kind) => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: null, error: httpError(status, code) });
    expect(await kindOf(proposeDayReplan(s.client, PROPOSE))).toBe(kind);
  });

  it('a network failure is "offline"', async () => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: null, error: new FunctionsFetchError(new TypeError('Network request failed')) });
    expect(await kindOf(applyDayReplan(s.client, APPLY))).toBe('offline');
  });

  it('a day replan timeout remains a generic failure', async () => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: null, error: new FunctionsFetchError(new DOMException('aborted', 'AbortError')) });
    const result = applyDayReplan(s.client, APPLY);
    await expect(result).rejects.toHaveProperty('constructor', TripPlanCallError);
    expect(await kindOf(result)).toBe('failed');
  });
});
