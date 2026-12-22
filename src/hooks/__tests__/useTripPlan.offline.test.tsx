import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { appLocalStore } from '@/data/app-local-store';
import { applyAppDayReplan, fetchAppPlaceDetails, fetchAppTripPlan, generateAppTripPlan, proposeAppDayReplan } from '@/data/app-trip-plan';
import type { LocalStore } from '@/data/local-store';
import { TripPlanCallError, TripPlanTimeoutError } from '@/data/trip-plan';
import { useGenerateTripPlan } from '@/hooks/useGenerateTripPlan';
import { placeDetailsKey, usePlaceDetails } from '@/hooks/usePlaceDetails';
import { usePlaceLocations } from '@/hooks/usePlaceLocations';
import { useReplanDay } from '@/hooks/useReplanDay';
import { useTripPlan } from '@/hooks/useTripPlan';
import type { GenerateTripPlanRequest, PlaceDetails, ReplanDayPropose, TripPlan } from '@/schemas';
import { resetNetwork, setNetwork } from '@/test/mock-network';

jest.mock('@/data/app-trip-plan', () => ({
  generateAppTripPlan: jest.fn(),
  fetchAppTripPlan: jest.fn(),
  fetchAppPlaceDetails: jest.fn(),
  proposeAppDayReplan: jest.fn(),
  applyAppDayReplan: jest.fn(),
}));
jest.mock('@/data/app-local-store', () => ({ appLocalStore: jest.fn() }));

const TRIP_ID = '00000000-0000-4000-8000-0000000000a1';
const plan: TripPlan = {
  tripId: TRIP_ID,
  model: 'm',
  createdAt: '2026-11-14T10:00:00+00:00',
  days: [{ date: '2026-12-01', cityIata: 'LIS', items: [{ placeId: 'p1', slot: 'morning', reason: 'r', forPeople: ['owner'] }] }],
};
const location = { latitude: 38.7, longitude: -9.1 };
const place = (placeId: string): PlaceDetails => ({ placeId, name: 'N', address: null, googleMapsUri: 'https://maps.google.com/?cid=1', websiteUri: null, location });
// The replan casts below are partial payloads: the hooks pass them to mocks and read only the fields given.
const request: GenerateTripPlanRequest = { tripId: TRIP_ID, scope: { kind: 'city_only' }, extraCities: [], preferences: [], locale: 'pl' };
const offlineError = new TripPlanCallError('offline', 'no network');

let store: LocalStore;
const clients: QueryClient[] = [];

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  clients.push(client);
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
}

const stored = () => store.cachedPlaceLocations(['p1', 'p2'], new Date().toISOString());

beforeEach(async () => {
  const { openTestDb } = jest.requireActual('@/test/node-sqlite');
  const { migrateLocalDb } = jest.requireActual('@/data/local-db');
  const { createLocalStore } = jest.requireActual('@/data/local-store');
  const db = openTestDb();
  await migrateLocalDb(db);
  store = createLocalStore(db);
  jest.mocked(appLocalStore).mockImplementation(async () => store);
  jest.mocked(fetchAppTripPlan).mockReset();
  jest.mocked(fetchAppPlaceDetails).mockReset();
  jest.mocked(generateAppTripPlan).mockReset();
});

afterEach(() => {
  clients.splice(0).forEach((client) => client.clear());
  onlineManager.setOnline(true);
  resetNetwork();
});

describe('plan offline', () => {
  it('a cold start without a network shows the copy without asking the server, and a reconnect replaces it', async () => {
    await store.cachePlan(plan, '2026-11-14T10:00:00Z');
    const newer = { ...plan, createdAt: '2026-11-15T10:00:00+00:00' };
    jest.mocked(fetchAppTripPlan).mockReturnValue(new Promise(() => {}));
    setNetwork({ isConnected: false, isInternetReachable: false });
    const { result } = await renderHook(() => useTripPlan(TRIP_ID), { wrapper: setup().wrapper });
    await waitFor(() => expect(result.current.data).toStrictEqual({ ...plan, savedAt: '2026-11-14T10:00:00Z', fromCopy: true }));
    expect(fetchAppTripPlan).not.toHaveBeenCalled();

    jest.mocked(fetchAppTripPlan).mockResolvedValue(newer);
    await act(async () => setNetwork({ isConnected: true, isInternetReachable: true }));
    await waitFor(() => expect(result.current.data).toStrictEqual({ ...newer, savedAt: expect.any(String) }));
  });

  it('returns the copy after a restart, even with the query client offline', async () => {
    jest.mocked(fetchAppTripPlan).mockResolvedValueOnce(plan).mockRejectedValue(offlineError);
    const first = await renderHook(() => useTripPlan(TRIP_ID), { wrapper: setup().wrapper });
    await waitFor(() => expect(first.result.current.data).toEqual({ ...plan, savedAt: expect.any(String) }));
    await first.unmount();

    onlineManager.setOnline(false);
    const { result } = await renderHook(() => useTripPlan(TRIP_ID), { wrapper: setup().wrapper });
    await waitFor(() => expect(result.current.data).toStrictEqual({ ...plan, savedAt: expect.any(String), fromCopy: true }));
  });

  it('reads the server again after a reconnect, for the plan and for names that failed', async () => {
    await store.cachePlan(plan, '2026-11-14T10:00:00Z');
    setNetwork({ isConnected: false });
    jest.mocked(fetchAppTripPlan).mockRejectedValue(offlineError);
    jest.mocked(fetchAppPlaceDetails).mockRejectedValue(offlineError);
    const { result } = await renderHook(() => ({ plan: useTripPlan(TRIP_ID), details: usePlaceDetails(['p1'], 'pl') }), { wrapper: setup().wrapper });
    await waitFor(() => expect(result.current.plan.data?.fromCopy).toBe(true));
    await waitFor(() => expect(result.current.details.isError).toBe(true));

    jest.mocked(fetchAppTripPlan).mockResolvedValue(plan);
    jest.mocked(fetchAppPlaceDetails).mockResolvedValue({ p1: place('p1') });
    await act(async () => setNetwork({ isConnected: true }));
    await waitFor(() => expect(result.current.plan.data).toStrictEqual({ ...plan, savedAt: expect.any(String) }));
    await waitFor(() => expect(result.current.details.data).toEqual({ p1: place('p1') }));
  });

  it('generation updates the copy and stores coordinates', async () => {
    jest.mocked(generateAppTripPlan).mockResolvedValue({ plan, places: [place('p1')], remainingToday: 2 });
    jest.mocked(fetchAppPlaceDetails).mockResolvedValue({});
    const { result } = await renderHook(() => useGenerateTripPlan(TRIP_ID), { wrapper: setup().wrapper });
    await act(async () => void (await result.current.mutateAsync(request)));
    await expect(store.cachedPlan(TRIP_ID)).resolves.toEqual({ ...plan, savedAt: expect.any(String) });
    await expect(stored()).resolves.toEqual({ p1: location });
  });

  it('generation succeeds with a broken store', async () => {
    jest.mocked(appLocalStore).mockRejectedValue(new Error('locked'));
    jest.mocked(generateAppTripPlan).mockResolvedValue({ plan, places: [place('p1')], remainingToday: 2 });
    const { result } = await renderHook(() => useGenerateTripPlan(TRIP_ID), { wrapper: setup().wrapper });
    await act(async () => void (await result.current.mutateAsync(request)));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  });

  it('recovery polling ignores the copy', async () => {
    jest.useFakeTimers({ now: Date.now() });
    try {
      await store.cachePlan(plan, '2026-11-14T09:00:00Z');
      const timeout = new TripPlanTimeoutError('timed out');
      jest.mocked(generateAppTripPlan).mockRejectedValue(timeout);
      jest.mocked(fetchAppTripPlan).mockRejectedValue(offlineError);
      const { result } = await renderHook(() => useGenerateTripPlan(TRIP_ID), { wrapper: setup().wrapper });
      await act(async () => result.current.mutate(request));
      await act(async () => jest.advanceTimersByTimeAsync(30_001));
      expect(result.current.error).toBe(timeout);
    } finally {
      jest.useRealTimers();
    }
  });

  it('a replan stores proposed coordinates, and apply updates the copy', async () => {
    jest.mocked(proposeAppDayReplan).mockResolvedValue({ draftId: TRIP_ID, items: [{ placeId: 'p2' }], places: [place('p2')], remainingToday: 2 } as never);
    jest.mocked(applyAppDayReplan).mockResolvedValue(plan);
    const { result } = await renderHook(() => useReplanDay(TRIP_ID), { wrapper: setup().wrapper });
    await act(async () => void (await result.current.propose.mutateAsync({ locale: 'pl' } as ReplanDayPropose)));
    await expect(stored()).resolves.toEqual({ p2: location });
    await expect(store.cachedPlan(TRIP_ID)).resolves.toBeNull();
    await act(async () => void (await result.current.apply.mutateAsync({ action: 'apply', tripId: TRIP_ID, draftId: TRIP_ID })));
    await expect(store.cachedPlan(TRIP_ID)).resolves.toEqual({ ...plan, savedAt: expect.any(String) });
  });

  it('stores only the coordinates that just arrived, not older merged ones', async () => {
    const { client, wrapper } = setup();
    client.setQueryData(placeDetailsKey(['p1', 'p2'], 'pl'), { p1: place('p1') });
    await client.invalidateQueries();
    jest.mocked(fetchAppPlaceDetails).mockResolvedValue({ p2: place('p2') });
    const { result } = await renderHook(() => usePlaceDetails(['p1', 'p2'], 'pl'), { wrapper });
    await waitFor(() => expect(result.current.data?.p2).toBeDefined());
    expect(result.current.data?.p1).toBeDefined();
    await expect(stored()).resolves.toEqual({ p2: location });
  });
});

describe('plan offline guards', () => {
  const broken = () => jest.mocked(appLocalStore).mockRejectedValue(new Error('locked'));

  it('a replan works with a broken store', async () => {
    broken();
    const proposal = { draftId: TRIP_ID, items: [{ placeId: 'p2' }], places: [place('p2')], remainingToday: 2 };
    jest.mocked(proposeAppDayReplan).mockResolvedValue(proposal as never);
    jest.mocked(applyAppDayReplan).mockResolvedValue(plan);
    const { result } = await renderHook(() => useReplanDay(TRIP_ID), { wrapper: setup().wrapper });
    await act(async () => void (await expect(result.current.propose.mutateAsync({ locale: 'pl' } as ReplanDayPropose)).resolves.toEqual(proposal)));
    await act(async () => void (await expect(result.current.apply.mutateAsync({ action: 'apply', tripId: TRIP_ID, draftId: TRIP_ID })).resolves.toEqual({ ...plan, savedAt: expect.any(String) })));
  });

  it('place details work with a broken store', async () => {
    broken();
    jest.mocked(fetchAppPlaceDetails).mockResolvedValue({ p1: place('p1') });
    const { result } = await renderHook(() => usePlaceDetails(['p1'], 'pl'), { wrapper: setup().wrapper });
    await waitFor(() => expect(result.current.data).toEqual({ p1: place('p1') }));
  });

  it('fromCopy never reaches the stored copy', async () => {
    await store.cachePlan(plan, '2026-11-14T10:00:00Z');
    jest.mocked(fetchAppTripPlan).mockRejectedValue(offlineError);
    const cachePlan = jest.spyOn(store, 'cachePlan');
    const { result } = await renderHook(() => useTripPlan(TRIP_ID), { wrapper: setup().wrapper });
    await waitFor(() => expect(result.current.data?.fromCopy).toBe(true));
    expect(cachePlan).not.toHaveBeenCalled();
    await expect(store.cachedPlan(TRIP_ID)).resolves.toStrictEqual({ ...plan, savedAt: '2026-11-14T10:00:00Z' });
  });
});

describe('when the shown plan was saved', () => {
  const NOW = '2026-12-22T14:30:00.000Z';
  // A fixed date, not `Date.now()`: the assertions compare the stamped `savedAt` with it.
  beforeEach(() => jest.useFakeTimers({ now: new Date(NOW), advanceTimers: true }));
  afterEach(() => jest.useRealTimers());

  const savedAt = (client: QueryClient) => client.getQueryData<{ savedAt?: string }>(['trip-plan', TRIP_ID])?.savedAt?.slice(0, 16);

  it('generation puts its time in the cache', async () => {
    jest.mocked(generateAppTripPlan).mockResolvedValue({ plan, places: [], remainingToday: 2 });
    jest.mocked(fetchAppPlaceDetails).mockResolvedValue({});
    const { client, wrapper } = setup();
    const { result } = await renderHook(() => useGenerateTripPlan(TRIP_ID), { wrapper });
    await act(async () => void (await result.current.mutateAsync(request)));
    await waitFor(() => expect(savedAt(client)).toBe(NOW.slice(0, 16)));
  });

  it('a recovered generation gives its time', async () => {
    const late = { ...plan, createdAt: NOW };
    jest.mocked(generateAppTripPlan).mockRejectedValue(new TripPlanTimeoutError('timed out'));
    jest.mocked(fetchAppTripPlan).mockResolvedValue(late);
    const { client, wrapper } = setup();
    const { result } = await renderHook(() => useGenerateTripPlan(TRIP_ID), { wrapper });
    await act(async () => void (await result.current.mutateAsync(request)));
    expect(savedAt(client)).toBe(NOW.slice(0, 16));
  });

  it('a day replan puts its time in the cache', async () => {
    jest.mocked(applyAppDayReplan).mockResolvedValue(plan);
    const { client, wrapper } = setup();
    const { result } = await renderHook(() => useReplanDay(TRIP_ID), { wrapper });
    await act(async () => void (await result.current.apply.mutateAsync({ action: 'apply', tripId: TRIP_ID, draftId: TRIP_ID })));
    expect(savedAt(client)).toBe(NOW.slice(0, 16));
  });
});

describe('usePlaceLocations', () => {
  it('returns the valid stored coordinates, also offline, and picks up new ones', async () => {
    await store.cachePlaceLocations({ p1: location }, new Date().toISOString());
    await store.cachePlaceLocations({ old: location }, '2020-01-01T00:00:00Z');
    onlineManager.setOnline(false);
    const { wrapper } = setup();
    const { result } = await renderHook(() => ({ at: usePlaceLocations(['p1', 'old', 'p2']), details: usePlaceDetails(['p2'], 'pl') }), { wrapper });
    await waitFor(() => expect(result.current.at.data).toStrictEqual({ p1: location }));

    jest.mocked(fetchAppPlaceDetails).mockResolvedValue({ p2: place('p2') });
    await act(async () => void (await result.current.details.refetch()));
    await waitFor(() => expect(result.current.at.data).toStrictEqual({ p1: location, p2: location }));
  });
});
