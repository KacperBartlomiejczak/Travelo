import type { SupabaseClient } from '@supabase/supabase-js';
import { PLAN_ADJUST_TIMEOUTS_MS, createAdjustPorts } from '../ports';
import { REPLAN_DAY_TIMEOUT_MS } from '../../../../src/data/fetch-timeout';
import type { PlanChangeRequest } from '../../../../src/schemas/plan-adjust';

const env = { placesApiKey: 'p-key', geminiApiKey: 'g', geminiModel: 'm', revenueCatSecretKey: 'rc' };
// Casts here are partial fakes: only what the port under test reads is provided.
const res = (status: number, json: unknown = {}) => ({ ok: status < 300, status, json: async () => json }) as Response;
const USER = '11111111-1111-4111-8111-111111111111';
const TRIP_ID = '22222222-2222-4222-8222-222222222222';
const REQ = '44444444-4444-4444-8444-444444444444';

const request: PlanChangeRequest = {
  id: REQ,
  tripId: TRIP_ID,
  requestedBy: USER,
  target: { kind: 'day', date: '2026-12-02' },
  reason: 'too_far',
  replacement: [{ placeId: 'new', slot: 'morning', reason: 'Nice.', forPeople: ['owner'] }],
  replacedPlaceIds: ['old'],
  status: 'draft',
  createdAt: '2026-12-01T12:00:00.000Z',
};
const row = {
  id: REQ,
  trip_id: TRIP_ID,
  requested_by: USER,
  target: request.target,
  reason: 'too_far',
  replacement: request.replacement,
  replaced_place_ids: ['old'],
  status: 'draft',
  created_at: '2026-12-01T12:00:00+00:00',
};

type Result = { data: unknown; error: { code?: string; message: string } | null };

// A query builder that records each call and resolves to the next result.
function fakeAdmin(...results: Result[]) {
  const queries: unknown[][][] = [];
  const next = () => results.shift() ?? { data: null, error: null };
  const builder = (log: unknown[][]): unknown =>
    new Proxy(
      {},
      {
        get: (_t, method: string) => {
          if (method === 'then') return (resolve: (r: Result) => unknown) => resolve(next());
          return (...args: unknown[]) => (log.push([method, ...args]), builder(log));
        },
      },
    );
  const admin = {
    from: (table: string) => {
      const log: unknown[][] = [['from', table]];
      queries.push(log);
      return builder(log);
    },
    rpc: (fn: string, args: unknown) => {
      const log: unknown[][] = [['rpc', fn, args]];
      queries.push(log);
      return builder(log);
    },
  };
  return { admin: admin as unknown as SupabaseClient, queries };
}

function setup(results: Result[] = [], fetchImpl: (url: string, init?: RequestInit) => Promise<Response> = async () => res(200)) {
  const { admin, queries } = fakeAdmin(...results);
  const fetchMock = jest.fn(fetchImpl);
  const ports = createAdjustPorts({ admin, fetch: fetchMock as unknown as typeof fetch, env, airports: [] });
  return { ports, queries, fetchMock };
}
const data = (value: unknown): Result => ({ data: value, error: null });
const fail = (code?: string): Result => ({ data: null, error: { code, message: 'db' } });

afterEach(() => jest.restoreAllMocks());

it('isViewer: any member row of the user in the trip', async () => {
  const { ports, queries } = setup([data([{ id: 'x' }]), data([]), fail()]);
  expect(await ports.isViewer(TRIP_ID, USER)).toBe(true);
  expect(queries[0]).toEqual([['from', 'trip_members'], ['select', 'id'], ['eq', 'trip_id', TRIP_ID], ['eq', 'user_id', USER], ['limit', 1]]);
  expect(await ports.isViewer(TRIP_ID, USER)).toBe(false);
  await expect(ports.isViewer(TRIP_ID, USER)).rejects.toBeTruthy();
});

it('quota is of kind plan_adjust', async () => {
  const { ports, queries } = setup([data(2), data(null)]);
  expect(await ports.consumeQuota(USER, 3)).toBe(2);
  await ports.refundQuota(USER);
  expect(queries.map((q) => q[0])).toEqual([
    ['rpc', 'consume_ai_quota', { p_user_id: USER, p_limit: 3, p_kind: 'plan_adjust' }],
    ['rpc', 'refund_ai_quota', { p_user_id: USER, p_kind: 'plan_adjust' }],
  ]);
});

it("remainingQuota reads today's (UTC) count without consuming", async () => {
  jest.useFakeTimers({ now: new Date('2026-12-22T23:30:00-02:00') });
  const { ports, queries } = setup([data({ count: 2 }), data(null), data({ count: 9 })]);
  expect(await ports.remainingQuota(USER, 3)).toBe(1);
  expect(queries[0]).toEqual([
    ['from', 'ai_usage'],
    ['select', 'count'],
    ['eq', 'user_id', USER],
    ['eq', 'kind', 'plan_adjust'],
    ['eq', 'day', '2026-12-23'],
    ['maybeSingle'],
  ]);
  expect(await ports.remainingQuota(USER, 3)).toBe(3);
  expect(await ports.remainingQuota(USER, 3)).toBe(0);
  jest.useRealTimers();
});

it('placeLocation asks Place Details for the location only', async () => {
  const location = { latitude: 1, longitude: 2 };
  const { ports, fetchMock } = setup([], async () => res(200, { location }));
  expect(await ports.placeLocation('a/b')).toEqual(location);
  const [url, init] = fetchMock.mock.calls[0]!;
  expect(url).toBe('https://places.googleapis.com/v1/places/a%2Fb');
  expect(init?.headers).toEqual({ 'X-Goog-Api-Key': 'p-key', 'X-Goog-FieldMask': 'location' });
  expect(init?.signal).toBeInstanceOf(AbortSignal);
  expect(await setup([], async () => res(200, {})).ports.placeLocation('x')).toBeNull();
  expect(await setup([], async () => res(404)).ports.placeLocation('x')).toBeNull();
  await expect(setup([], async () => res(500)).ports.placeLocation('x')).rejects.toThrow('500');
});

it('saveDraft updates the existing draft in one write, else inserts, and retries a lost insert race', async () => {
  const updated = setup([data([{ id: REQ }])]);
  await updated.ports.saveDraft(request);
  expect(updated.queries).toHaveLength(1);
  const { id, trip_id, requested_by, status, ...rest } = row;
  const written = { id, trip_id, requested_by, ...rest, status, created_at: request.createdAt };
  expect(updated.queries[0]).toEqual([
    ['from', 'plan_change_requests'],
    ['update', written],
    ['eq', 'trip_id', TRIP_ID],
    ['eq', 'requested_by', USER],
    ['eq', 'status', 'draft'],
    ['select', 'id'],
  ]);
  const inserted = setup([data([]), data(null)]);
  await inserted.ports.saveDraft(request);
  expect(inserted.queries[1]).toEqual([['from', 'plan_change_requests'], ['insert', written]]);
  const raced = setup([data([]), fail('23505'), data([{ id: REQ }])]);
  await raced.ports.saveDraft(request);
  expect(raced.queries).toHaveLength(3);
  await expect(setup([fail()]).ports.saveDraft(request)).rejects.toBeTruthy();
  await expect(setup([data([]), fail('23503')]).ports.saveDraft(request)).resolves.toBe('gone');
  // The draft in the way was sent meanwhile.
  await expect(setup([data([]), fail('23505'), data([])]).ports.saveDraft(request)).resolves.toBe('conflict');
  await expect(setup([data([]), fail('08006')]).ports.saveDraft(request)).rejects.toBeTruthy();
});

it('loadRequest and listRequests parse the rows', async () => {
  const { ports, queries } = setup([data(row), data(null), data([row]), data({ ...row, status: 'odd' })]);
  expect(await ports.loadRequest(REQ, TRIP_ID)).toEqual(request);
  expect(queries[0]!.slice(2)).toEqual([['eq', 'id', REQ], ['eq', 'trip_id', TRIP_ID], ['maybeSingle']]);
  expect(await ports.loadRequest(REQ, TRIP_ID)).toBeNull();
  expect(await ports.listRequests(TRIP_ID, ['accepted', 'rejected'])).toEqual([request]);
  expect(queries[2]!.slice(2)).toEqual([['eq', 'trip_id', TRIP_ID], ['in', 'status', ['accepted', 'rejected']]]);
  await expect(ports.loadRequest(REQ, TRIP_ID)).rejects.toThrow();
});

it('setStatus is conditional on the current status', async () => {
  const { ports, queries } = setup([data([{ id: REQ }]), data([]), fail('23505'), fail('42501')]);
  expect(await ports.setStatus(REQ, 'draft', 'pending')).toBe('ok');
  expect(queries[0]).toEqual([
    ['from', 'plan_change_requests'],
    ['update', { status: 'pending' }],
    ['eq', 'id', REQ],
    ['eq', 'status', 'draft'],
    ['select', 'id'],
  ]);
  expect(await ports.setStatus(REQ, 'draft', 'pending')).toBe('conflict');
  expect(await ports.setStatus(REQ, 'draft', 'pending')).toBe('duplicate');
  await expect(ports.setStatus(REQ, 'draft', 'pending')).rejects.toBeTruthy();
});

it('acceptChange calls accept_plan_change with the raw version', async () => {
  const { ports, queries } = setup([data('plan_changed'), data('huh'), fail()]);
  expect(await ports.acceptChange(TRIP_ID, REQ, [], 'v', 'next')).toBe('plan_changed');
  expect(queries[0]![0]).toEqual([
    'rpc',
    'accept_plan_change',
    { p_trip_id: TRIP_ID, p_request_id: REQ, p_days: [], p_expected_version: 'v', p_next_created_at: 'next' },
  ]);
  await expect(ports.acceptChange(TRIP_ID, REQ, [], 'v', 'next')).rejects.toThrow();
  await expect(ports.acceptChange(TRIP_ID, REQ, [], 'v', 'next')).rejects.toBeTruthy();
});

it('acceptChange sends no settings: the saved wizard choices stay', async () => {
  const { ports, queries } = setup([data('accepted')]);
  await ports.acceptChange(TRIP_ID, REQ, [], 'v', 'next');
  expect(queries).toHaveLength(1);
  expect(JSON.stringify(queries[0])).not.toContain('settings');
});

it.each([
  ['generateReplacement', 'items'],
  ['generateKeep', 'keep'],
] as const)('%s asks Gemini for %s with its own timeout', async (name, property) => {
  const timeout = jest.spyOn(AbortSignal, 'timeout');
  const { ports, fetchMock } = setup([], async () => res(200, { candidates: [{ content: { parts: [{ text: 'T' }] } }] }));
  expect(await ports[name]({ systemInstruction: 'S', data: 'D' })).toBe('T');
  expect(timeout).toHaveBeenCalledWith(PLAN_ADJUST_TIMEOUTS_MS.gemini);
  const body = JSON.parse(String(fetchMock.mock.calls[0]![1]?.body));
  expect(Object.keys(body.generationConfig.responseJsonSchema.properties)).toEqual([property]);
});

it('keeps the worst case under 55 s, below the 60 s the app waits', async () => {
  const { revenueCat, placeDetails, nearbySearch, gemini } = PLAN_ADJUST_TIMEOUTS_MS;
  // At most two Place Details calls (the place, then the day's town) and two searches.
  expect(revenueCat + 2 * placeDetails + 2 * nearbySearch + gemini).toBeLessThan(55_000);
  expect(REPLAN_DAY_TIMEOUT_MS).toBe(60_000);
  const timeout = jest.spyOn(AbortSignal, 'timeout');
  const { ports } = setup([], async () => res(200, {}));
  await ports.nearbySearch({});
  expect(timeout).toHaveBeenLastCalledWith(nearbySearch);
  await ports.placeLocation('x');
  expect(timeout).toHaveBeenLastCalledWith(placeDetails);
});

it('addPlaceProposal and acceptPlace go through the locking functions', async () => {
  const proposal: PlanChangeRequest = {
    ...request,
    target: { kind: 'place', placeId: 'picked' },
    reason: null,
    replacement: [],
    replacedPlaceIds: [],
    status: 'pending',
  };
  const { ports, queries } = setup([data('ok'), data('duplicate'), data('limit_reached'), data('accepted'), data('not_pending'), fail(), data('nope')]);
  expect(await ports.addPlaceProposal(proposal, ['s'], 10)).toBe('ok');
  expect(queries[0]).toEqual([
    ['rpc', 'add_place_proposal', { p_id: REQ, p_trip_id: TRIP_ID, p_user_id: USER, p_place_id: 'picked', p_settled: ['s'], p_limit: 10 }],
  ]);
  expect(await ports.addPlaceProposal(proposal, [], 10)).toBe('duplicate');
  expect(await ports.addPlaceProposal(proposal, [], 10)).toBe('limit_reached');
  expect(await ports.acceptPlace(TRIP_ID, REQ, ['s'], 10)).toBe('accepted');
  expect(queries[3]).toEqual([['rpc', 'accept_place_proposal', { p_trip_id: TRIP_ID, p_request_id: REQ, p_settled: ['s'], p_limit: 10 }]]);
  expect(await ports.acceptPlace(TRIP_ID, REQ, [], 10)).toBe('not_pending');
  await expect(ports.acceptPlace(TRIP_ID, REQ, [], 10)).rejects.toBeTruthy();
  await expect(ports.acceptPlace(TRIP_ID, REQ, [], 10)).rejects.toBeTruthy();
});

it('friendMemberIds: member id by linked user', async () => {
  const { ports, queries } = setup([data([{ id: 'member-1', user_id: USER }, { id: 'member-2', user_id: null }]), fail()]);
  expect(await ports.friendMemberIds(TRIP_ID)).toEqual({ [USER]: 'member-1' });
  expect(queries[0]).toEqual([['from', 'trip_members'], ['select', 'id,user_id'], ['eq', 'trip_id', TRIP_ID]]);
  await expect(ports.friendMemberIds(TRIP_ID)).rejects.toBeTruthy();
});

it('isPro is the trip-aware check: an unlocked trip is PRO without asking RevenueCat', async () => {
  const { ports, queries, fetchMock } = setup([data({ trip_id: TRIP_ID })], async () => res(500));
  expect(await ports.isPro(USER, TRIP_ID)).toBe(true);
  expect(fetchMock).not.toHaveBeenCalled();
  expect(queries[0]).toEqual([['from', 'trip_unlocks'], ['select', 'trip_id'], ['eq', 'trip_id', TRIP_ID], ['maybeSingle']]);
});
