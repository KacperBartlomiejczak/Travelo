import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { appLocalStore } from '@/data/app-local-store';
import { acceptAppPlanChange, proposeAppPlanChange, rejectAppPlanChange, sendAppPlanChange } from '@/data/app-plan-adjust';
import { startNewUserEpoch, type LocalStore } from '@/data/local-store';
import { PlanAdjustCallError } from '@/data/plan-adjust';
import { placeDetailsKey } from '@/hooks/usePlaceDetails';
import { usePlanAdjust } from '@/hooks/usePlanAdjust';
import { planChangeRequestsKey } from '@/hooks/usePlanChangeRequests';
import { tripPlanKey } from '@/hooks/useTripPlan';
import type { AdjustPlanPropose, PlaceDetails, PlanChangeRequest, TripPlan } from '@/schemas';

jest.mock('@/data/app-plan-adjust', () => ({
  proposeAppPlanChange: jest.fn(),
  sendAppPlanChange: jest.fn(),
  acceptAppPlanChange: jest.fn(),
  rejectAppPlanChange: jest.fn(),
  fetchAppPlanChangeRequests: jest.fn(),
}));
jest.mock('@/data/app-trip-plan', () => ({}));
jest.mock('@/data/app-local-store', () => ({ appLocalStore: jest.fn() }));

const TRIP_ID = '00000000-0000-4000-8000-0000000000a1';
const request = (id: string, status: PlanChangeRequest['status']): PlanChangeRequest => ({
  id,
  tripId: TRIP_ID,
  requestedBy: '33333333-3333-4333-8333-333333333333',
  target: { kind: 'item', date: '2026-12-01', slot: 'morning', placeId: 'p1' },
  reason: 'too_far',
  replacement: [{ placeId: 'p2', slot: 'morning', reason: 'r', forPeople: ['owner'] }],
  replacedPlaceIds: ['p1'],
  status,
  createdAt: '2026-11-14T10:00:00+00:00',
});
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const settings = { scope: { kind: 'city_only' as const }, extraCities: [], preferences: [] };
const oldPlan: TripPlan = {
  tripId: TRIP_ID,
  model: 'm',
  createdAt: '2026-11-14T10:00:00+00:00',
  days: [{ date: '2026-12-01', cityIata: 'LIS', items: [{ placeId: 'p1', slot: 'morning', reason: 'r', forPeople: ['owner'] }] }],
  settings,
};
// The accept answer has no `settings` key.
const newPlan: TripPlan = {
  tripId: TRIP_ID,
  model: 'm',
  createdAt: '2026-11-14T11:00:00+00:00',
  days: [{ date: '2026-12-01', cityIata: 'LIS', items: [{ placeId: 'p2', slot: 'morning', reason: 'r', forPeople: ['owner'] }] }],
};
const location = { latitude: 38.7, longitude: -9.1 };
const place: PlaceDetails = { placeId: 'p2', name: 'N', address: null, googleMapsUri: 'https://maps.google.com/?cid=1', websiteUri: null, location };
const propose: AdjustPlanPropose = { action: 'propose', tripId: TRIP_ID, target: request(A, 'draft').target, reason: 'too_far', locale: 'en' };
const onRequest = { tripId: TRIP_ID, requestId: A };

let store: LocalStore;
let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
const list = () => client.getQueryData<PlanChangeRequest[]>(planChangeRequestsKey(TRIP_ID));
const invalidated = (key: readonly unknown[]) => client.getQueryState(key)?.isInvalidated;
const render = async () => (await renderHook(() => usePlanAdjust(TRIP_ID), { wrapper })).result;

beforeEach(async () => {
  const { openTestDb } = jest.requireActual('@/test/node-sqlite');
  const { migrateLocalDb } = jest.requireActual('@/data/local-db');
  const { createLocalStore } = jest.requireActual('@/data/local-store');
  const db = openTestDb();
  await migrateLocalDb(db);
  store = createLocalStore(db);
  jest.mocked(appLocalStore).mockImplementation(async () => store);
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  client.setQueryData(tripPlanKey(TRIP_ID), oldPlan);
  client.setQueryData(planChangeRequestsKey(TRIP_ID), [request(B, 'pending'), request(A, 'pending')]);
  jest.mocked(proposeAppPlanChange).mockReset().mockResolvedValue({ request: request(A, 'draft'), places: [place], remainingToday: 2 });
  jest.mocked(sendAppPlanChange).mockReset().mockResolvedValue({ request: request(A, 'pending') });
  jest.mocked(acceptAppPlanChange).mockReset().mockResolvedValue({ request: request(A, 'accepted'), plan: newPlan });
  jest.mocked(rejectAppPlanChange).mockReset().mockResolvedValue({ request: request(A, 'rejected') });
});

afterEach(() => client.clear());

describe('propose', () => {
  it('keeps the details in memory and the coordinates in the store; the draft stays out of the list and the plan', async () => {
    const result = await render();
    await act(async () => void (await result.current.propose.mutateAsync(propose)));
    expect(proposeAppPlanChange).toHaveBeenCalledWith(propose);
    expect(client.getQueryData(placeDetailsKey(['p2'], 'en'))).toEqual({ p2: place });
    await expect(store.cachedPlaceLocations(['p2'], new Date().toISOString())).resolves.toEqual({ p2: location });
    expect(client.getQueryData(tripPlanKey(TRIP_ID))).toBe(oldPlan);
    expect(list()).toHaveLength(2);
  });

  it('an answer without places leaves cached details alone', async () => {
    client.setQueryData(placeDetailsKey(['p2'], 'en'), { p2: place });
    jest.mocked(proposeAppPlanChange).mockResolvedValue({ request: request(A, 'draft'), places: [], remainingToday: 2 });
    const result = await render();
    await act(async () => void (await result.current.propose.mutateAsync(propose)));
    expect(client.getQueryData(placeDetailsKey(['p2'], 'en'))).toEqual({ p2: place });
  });

  it('a broken local store breaks nothing', async () => {
    jest.mocked(appLocalStore).mockRejectedValue(new Error('broken'));
    const result = await render();
    await act(async () => void (await result.current.propose.mutateAsync(propose)));
    expect(client.getQueryData(placeDetailsKey(['p2'], 'en'))).toEqual({ p2: place });
  });
});

// `as never`: `send` and `reject` take different inputs, and one call covers both here and below.
describe.each([
  ['send', 'pending'],
  ['reject', 'rejected'],
] as const)('%s', (action, status) => {
  it('updates the request in the list and reads the list again', async () => {
    const result = await render();
    await act(async () => void (await result.current[action].mutateAsync({ action, ...onRequest } as never)));
    expect(list()).toEqual([request(B, 'pending'), request(A, status)]);
    expect(invalidated(planChangeRequestsKey(TRIP_ID))).toBe(true);
    expect(invalidated(tripPlanKey(TRIP_ID))).toBe(false);
  });
});

it('send adds a request the list did not have yet, as the newest', async () => {
  client.setQueryData(planChangeRequestsKey(TRIP_ID), [request(B, 'pending')]);
  const result = await render();
  await act(async () => void (await result.current.send.mutateAsync({ action: 'send', ...onRequest })));
  expect(list()).toEqual([request(A, 'pending'), request(B, 'pending')]);
});

it('send does not invent a list that was never read', async () => {
  client.removeQueries({ queryKey: planChangeRequestsKey(TRIP_ID) });
  const result = await render();
  await act(async () => void (await result.current.send.mutateAsync({ action: 'send', ...onRequest })));
  expect(list()).toBeUndefined();
});

describe('accept', () => {
  const accept = async (result: Awaited<ReturnType<typeof render>>) =>
    act(async () => void (await result.current.accept.mutateAsync({ action: 'accept', ...onRequest })));

  it('caches the new plan and its offline copy, keeping the settings, and reads the list again', async () => {
    const result = await render();
    await accept(result);
    expect(client.getQueryData(tripPlanKey(TRIP_ID))).toEqual({ ...newPlan, settings, savedAt: expect.any(String) });
    await expect(store.cachedPlan(TRIP_ID)).resolves.toMatchObject({ createdAt: newPlan.createdAt, settings });
    expect(list()).toEqual([request(B, 'pending'), request(A, 'accepted')]);
    expect(invalidated(planChangeRequestsKey(TRIP_ID))).toBe(true);
  });

  it('keeps the settings of the offline copy when no plan is in memory', async () => {
    await store.cachePlan(oldPlan, '2026-11-14T10:00:00.000Z');
    client.removeQueries({ queryKey: tripPlanKey(TRIP_ID) });
    const result = await render();
    await accept(result);
    expect(client.getQueryData(tripPlanKey(TRIP_ID))).toMatchObject({ settings });
  });

  it('a broken local store breaks nothing', async () => {
    jest.mocked(appLocalStore).mockRejectedValue(new Error('broken'));
    const result = await render();
    await accept(result);
    expect(client.getQueryData(tripPlanKey(TRIP_ID))).toMatchObject({ createdAt: newPlan.createdAt, settings });
  });

  it('writes no copy for a user who was switched away in the middle', async () => {
    jest.mocked(acceptAppPlanChange).mockImplementation(async () => {
      startNewUserEpoch();
      // The epoch opens again once the previous user is forgotten.
      await store.clearUserData();
      return { request: request(A, 'accepted'), plan: newPlan };
    });
    const result = await render();
    await accept(result);
    await expect(store.cachedPlan(TRIP_ID)).resolves.toBeNull();
  });
});

describe.each(['send', 'accept', 'reject'] as const)('%s that fails', (action) => {
  const app = { send: sendAppPlanChange, accept: acceptAppPlanChange, reject: rejectAppPlanChange };
  const run = async (kind: 'expired' | 'not_found' | 'failed') => {
    jest.mocked(app[action]).mockRejectedValue(new PlanAdjustCallError(kind, kind));
    const result = await render();
    await act(async () => void (await result.current[action].mutateAsync({ action, ...onRequest } as never).catch(() => {})));
  };

  it.each(['expired', 'not_found'] as const)('with %s reads the list and the plan again', async (kind) => {
    await run(kind);
    expect(invalidated(planChangeRequestsKey(TRIP_ID))).toBe(true);
    expect(invalidated(tripPlanKey(TRIP_ID))).toBe(true);
  });

  it('with another error reads nothing again', async () => {
    await run('failed');
    expect(invalidated(planChangeRequestsKey(TRIP_ID))).toBe(false);
    expect(invalidated(tripPlanKey(TRIP_ID))).toBe(false);
  });
});

describe('Discover place proposals', () => {
  const placeRequest = (status: PlanChangeRequest['status']): PlanChangeRequest => ({
    ...request(A, status),
    target: { kind: 'place', placeId: 'picked' },
    reason: null,
    replacement: [],
    replacedPlaceIds: [],
  });
  const proposePlace: AdjustPlanPropose = { action: 'propose', tripId: TRIP_ID, target: { kind: 'place', placeId: 'picked' }, locale: 'en' };

  it('a proposal waits at once: it joins the list, the plan stays', async () => {
    client.setQueryData(planChangeRequestsKey(TRIP_ID), [request(B, 'pending')]);
    jest.mocked(proposeAppPlanChange).mockResolvedValue({ request: placeRequest('pending'), places: [], remainingToday: 3 });
    const result = await render();
    await act(async () => void (await result.current.propose.mutateAsync(proposePlace)));
    expect(list()).toEqual([placeRequest('pending'), request(B, 'pending')]);
    expect(client.getQueryData(tripPlanKey(TRIP_ID))).toBe(oldPlan);
    expect(invalidated(tripPlanKey(TRIP_ID))).toBe(false);
  });

  it('accepting one leaves the cached plan and the offline copy alone', async () => {
    await store.cachePlan(oldPlan, '2026-11-14T10:00:00.000Z');
    jest.mocked(acceptAppPlanChange).mockResolvedValue({ request: placeRequest('accepted') });
    const result = await render();
    await act(async () => void (await result.current.accept.mutateAsync({ action: 'accept', ...onRequest })));
    expect(client.getQueryData(tripPlanKey(TRIP_ID))).toBe(oldPlan);
    expect(invalidated(tripPlanKey(TRIP_ID))).toBe(false);
    await expect(store.cachedPlan(TRIP_ID)).resolves.toMatchObject({ createdAt: oldPlan.createdAt });
    expect(list()).toEqual([request(B, 'pending'), placeRequest('accepted')]);
  });

  it.each([
    ['already_pending', false],
    ['already_in_plan', true],
  ] as const)('a proposal refused with %s reads the list again', async (kind, readsPlan) => {
    jest.mocked(proposeAppPlanChange).mockRejectedValue(new PlanAdjustCallError(kind, kind));
    const result = await render();
    await act(async () => void (await result.current.propose.mutateAsync(proposePlace).catch(() => {})));
    expect(invalidated(planChangeRequestsKey(TRIP_ID))).toBe(true);
    expect(invalidated(tripPlanKey(TRIP_ID))).toBe(readsPlan);
  });
});

// Gaps from step 8.
describe('accept guards', () => {
  const accept = async (result: Awaited<ReturnType<typeof render>>) =>
    act(async () => void (await result.current.accept.mutateAsync({ action: 'accept', ...onRequest })));

  it('writes no copy when the store was reopened for another user while the call ran', async () => {
    jest.mocked(acceptAppPlanChange).mockImplementation(async () => {
      startNewUserEpoch();
      await store.clearUserData();
      // The next user's store: it captures the new epoch, so only the epoch taken before the call stops the write.
      const { openTestDb } = jest.requireActual('@/test/node-sqlite');
      const { migrateLocalDb } = jest.requireActual('@/data/local-db');
      const { createLocalStore } = jest.requireActual('@/data/local-store');
      const db = openTestDb();
      await migrateLocalDb(db);
      store = createLocalStore(db);
      return { request: request(A, 'accepted'), plan: newPlan };
    });
    const result = await render();
    await accept(result);
    await expect(store.cachedPlan(TRIP_ID)).resolves.toBeNull();
  });

  it('a plan read that was running does not write over the new plan', async () => {
    let answer!: (plan: TripPlan) => void;
    const reading = client
      .fetchQuery({ queryKey: tripPlanKey(TRIP_ID), queryFn: () => new Promise<TripPlan>((resolve) => (answer = resolve)), staleTime: 0 })
      .catch(() => {});
    const result = await render();
    await accept(result);
    await act(async () => {
      answer(oldPlan);
      await reading;
    });
    expect(client.getQueryData(tripPlanKey(TRIP_ID))).toMatchObject({ createdAt: newPlan.createdAt });
  });
});
