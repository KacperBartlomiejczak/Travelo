import { acceptPlanChange, fetchPlanChangeRequests, PlanAdjustCallError, proposePlanChange, rejectPlanChange, sendPlanChange } from '@/data/plan-adjust';
import type { AdjustPlanPropose, PlanChangeRequest } from '@/schemas';
import { fakeSupabase, NETWORK_FAILURE } from '@/test/fake-supabase';

const { FunctionsFetchError, FunctionsHttpError } = jest.requireActual('@supabase/supabase-js');

const TRIP_ID = '9d3c1b2a-0f4e-4d5c-8b6a-7e8f9a0b1c2d';
const REQUEST_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = '33333333-3333-4333-8333-333333333333';
const request: PlanChangeRequest = {
  id: REQUEST_ID,
  tripId: TRIP_ID,
  requestedBy: USER_ID,
  target: { kind: 'item', date: '2026-12-01', slot: 'morning', placeId: 'p1' },
  reason: 'too_far',
  replacement: [{ placeId: 'p2', slot: 'morning', reason: 'Closer', forPeople: ['owner'] }],
  replacedPlaceIds: ['p1'],
  status: 'pending',
  createdAt: '2026-11-14T10:00:00.123456+00:00',
};
const row = {
  id: request.id,
  trip_id: request.tripId,
  requested_by: request.requestedBy,
  target: request.target,
  reason: request.reason,
  replacement: request.replacement,
  replaced_place_ids: request.replacedPlaceIds,
  status: request.status,
  created_at: request.createdAt,
};
const plan = {
  tripId: TRIP_ID,
  days: [{ date: '2026-12-01', cityIata: 'LIS', items: request.replacement }],
  model: 'gemini-x',
  createdAt: '2026-11-14T11:00:00+00:00',
};
const propose: AdjustPlanPropose = { action: 'propose', tripId: TRIP_ID, target: request.target, reason: 'too_far', locale: 'en' };
const onRequest = { tripId: TRIP_ID, requestId: REQUEST_ID };

const actions = [
  ['propose', (c: Parameters<typeof proposePlanChange>[0]) => proposePlanChange(c, propose), propose, { request, places: [], remainingToday: 2 }],
  ['send', (c: Parameters<typeof proposePlanChange>[0]) => sendPlanChange(c, { action: 'send', ...onRequest }), { action: 'send', ...onRequest }, { request }],
  ['accept', (c: Parameters<typeof proposePlanChange>[0]) => acceptPlanChange(c, { action: 'accept', ...onRequest }), { action: 'accept', ...onRequest }, { request, plan }],
  ['reject', (c: Parameters<typeof proposePlanChange>[0]) => rejectPlanChange(c, { action: 'reject', ...onRequest }), { action: 'reject', ...onRequest }, { request }],
] as const;

const kindOf = async (promise: Promise<unknown>) => {
  const error = await promise.then(
    () => null,
    (failure: unknown) => failure,
  );
  expect(error).toBeInstanceOf(PlanAdjustCallError);
  return (error as PlanAdjustCallError).kind;
};

describe.each(actions)('adjust-plan %s', (_name, call, body, response) => {
  it('invokes adjust-plan with the validated request and returns the validated response', async () => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: response, error: null });
    await expect(call(s.client)).resolves.toEqual(response);
    expect(s.invoke.mock.calls).toEqual([['adjust-plan', { body }]]);
  });

  it('a response of the wrong shape is "failed"', async () => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: { request: {} }, error: null });
    expect(await kindOf(call(s.client))).toBe('failed');
  });
});

describe('adjust-plan errors', () => {
  it('an invalid request fails before any call', async () => {
    const s = fakeSupabase();
    expect(await kindOf(sendPlanChange(s.client, { action: 'send', tripId: 'nope', requestId: REQUEST_ID }))).toBe('failed');
    expect(s.invoke).not.toHaveBeenCalled();
  });

  it.each([
    [403, 'forbidden', 'forbidden'],
    [403, 'pro_required', 'pro_required'],
    [404, 'not_found', 'not_found'],
    [409, 'expired', 'expired'],
    [409, 'already_pending', 'already_pending'],
    [409, 'already_in_plan', 'already_in_plan'],
    [422, 'no_places', 'no_places'],
    [429, 'limit_reached', 'limit_reached'],
    [401, 'unauthorized', 'unauthorized'],
    [400, 'invalid_input', 'failed'],
    [500, 'upstream_failed', 'failed'],
    [502, 'upstream_failed', 'failed'],
    [503, 'upstream_failed', 'failed'],
  ])('HTTP %i %s becomes "%s"', async (status, code, kind) => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: null, error: new FunctionsHttpError({ status, json: async () => ({ error: code }) }) });
    expect(await kindOf(proposePlanChange(s.client, propose))).toBe(kind);
  });

  it.each([
    [new TypeError('Network request failed'), 'offline'],
    [new DOMException('aborted', 'AbortError'), 'failed'],
  ])('a failed fetch (%s) is "%s"', async (cause, kind) => {
    const s = fakeSupabase();
    s.invoke.mockResolvedValueOnce({ data: null, error: new FunctionsFetchError(cause) });
    expect(await kindOf(proposePlanChange(s.client, propose))).toBe(kind);
  });
});

describe('fetchPlanChangeRequests', () => {
  it('reads the trip requests without drafts, newest first, mapped from snake_case', async () => {
    const s = fakeSupabase();
    s.respond('plan_change_requests', { data: [row] });
    await expect(fetchPlanChangeRequests(s.client, TRIP_ID)).resolves.toEqual([request]);
    expect(s.queries[0].ops).toEqual([
      ['select', ['id, trip_id, requested_by, target, reason, replacement, replaced_place_ids, status, created_at']],
      ['eq', ['trip_id', TRIP_ID]],
      ['neq', ['status', 'draft']],
      ['order', ['created_at', { ascending: false }]],
    ]);
  });

  it('passes the signal on, without retries', async () => {
    const s = fakeSupabase();
    const { signal } = new AbortController();
    await fetchPlanChangeRequests(s.client, TRIP_ID, signal);
    expect(s.queries[0].ops.slice(-2)).toEqual([
      ['abortSignal', [signal]],
      ['retry', [false]],
    ]);
  });

  it('skips a row it cannot read and keeps the rest', async () => {
    const s = fakeSupabase();
    s.respond('plan_change_requests', { data: [{ ...row, status: 'unknown' }, row] });
    await expect(fetchPlanChangeRequests(s.client, TRIP_ID)).resolves.toEqual([request]);
  });

  it('no rows is an empty list', async () => {
    const s = fakeSupabase();
    s.respond('plan_change_requests', { data: [] });
    await expect(fetchPlanChangeRequests(s.client, TRIP_ID)).resolves.toEqual([]);
  });

  it.each([
    [NETWORK_FAILURE, 'offline'],
    [{ error: { message: 'relation "plan_change_requests" does not exist', code: '42P01' }, status: 404 }, 'failed'],
  ])('a failed read is its kind', async (response, kind) => {
    const s = fakeSupabase();
    s.respond('plan_change_requests', response);
    expect(await kindOf(fetchPlanChangeRequests(s.client, TRIP_ID))).toBe(kind);
  });
});

describe('Discover place proposals', () => {
  const placeRequest = {
    ...request,
    target: { kind: 'place' as const, placeId: 'picked' },
    reason: null,
    replacement: [],
    replacedPlaceIds: [],
    status: 'accepted' as const,
  };
  // A fake with only `functions.invoke`; `never` lets it stand in for the whole Supabase client.
  const client = (answer: unknown, error: unknown = null) =>
    ({ functions: { invoke: jest.fn().mockResolvedValue({ data: answer, error }) } }) as never;

  it('proposes without a reason', async () => {
    const answer = { request: { ...placeRequest, status: 'pending' }, places: [], remainingToday: 3 };
    const input = { action: 'propose' as const, tripId: request.tripId, target: placeRequest.target, locale: 'en' as const };
    await expect(proposePlanChange(client(answer), input)).resolves.toEqual(answer);
  });

  it('accepts an answer without a plan for a place, and only for a place', async () => {
    const accept = { action: 'accept' as const, ...onRequest };
    await expect(acceptPlanChange(client({ request: placeRequest }), accept)).resolves.toEqual({ request: placeRequest });
    await expect(acceptPlanChange(client({ request: placeRequest, plan }), accept)).rejects.toMatchObject({ kind: 'failed' });
    await expect(acceptPlanChange(client({ request }), accept)).rejects.toMatchObject({ kind: 'failed' });
  });
});
