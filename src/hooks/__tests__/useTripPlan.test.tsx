import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { fetchAppPlaceDetails, fetchAppTripPlan, generateAppTripPlan } from '@/data/app-trip-plan';
import { TripPlanCallError, TripPlanTimeoutError } from '@/data/trip-plan';
import { useGenerateTripPlan } from '@/hooks/useGenerateTripPlan';
import { usePlaceDetails } from '@/hooks/usePlaceDetails';
import { tripPlanKey, useTripPlan } from '@/hooks/useTripPlan';
import type { GenerateTripPlanRequest, GenerateTripPlanResponse } from '@/schemas';

jest.mock('@/data/app-trip-plan', () => ({ generateAppTripPlan: jest.fn(), fetchAppTripPlan: jest.fn(), fetchAppPlaceDetails: jest.fn() }));

const TRIP_ID = '00000000-0000-4000-8000-0000000000a1';
const plan = {
  tripId: TRIP_ID,
  model: 'm',
  createdAt: '2026-11-14T10:00:00+00:00',
  days: [{ date: '2026-12-01', cityIata: 'LIS', items: [{ placeId: 'p1', slot: 'morning' as const, reason: 'r', forPeople: ['owner'] }] }],
};
const place = { placeId: 'p1', name: 'Alfama', address: null, googleMapsUri: 'https://maps.google.com/?cid=1', websiteUri: null, location: null };
const response: GenerateTripPlanResponse = { plan, places: [place], remainingToday: 2 };
const request: GenerateTripPlanRequest = { tripId: TRIP_ID, scope: { kind: 'city_only' }, extraCities: [], preferences: [], locale: 'pl' };

function setup(client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } })) {
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return wrapper;
}

beforeEach(() => {
  jest.mocked(fetchAppTripPlan).mockReset();
  jest.mocked(fetchAppPlaceDetails).mockReset();
  jest.mocked(generateAppTripPlan).mockReset();
});

describe('trip plan hooks', () => {
  it('useTripPlan returns the saved plan, or null', async () => {
    jest.mocked(fetchAppTripPlan).mockResolvedValue(null);
    const { result } = await renderHook(() => useTripPlan(TRIP_ID), { wrapper: setup() });
    await waitFor(() => expect(result.current.data).toBeNull());
    expect(fetchAppTripPlan).toHaveBeenCalledWith(TRIP_ID);
  });

  it('usePlaceDetails does not fetch for empty ids', async () => {
    const { result } = await renderHook(() => usePlaceDetails([], 'pl'), { wrapper: setup() });
    expect(result.current.fetchStatus).toBe('idle');
    expect(fetchAppPlaceDetails).not.toHaveBeenCalled();
  });

  it('a successful generation fills the plan cache and the details cache, then refreshes the details once in the background', async () => {
    jest.mocked(generateAppTripPlan).mockResolvedValue(response);
    jest.mocked(fetchAppTripPlan).mockResolvedValue(null);
    jest.mocked(fetchAppPlaceDetails).mockResolvedValue({});
    const { result } = await renderHook(
      () => ({ gen: useGenerateTripPlan(TRIP_ID), plan: useTripPlan(TRIP_ID), details: usePlaceDetails(['p1'], 'pl') }),
      { wrapper: setup() },
    );
    await waitFor(() => expect(result.current.plan.data).toBeNull());
    jest.mocked(fetchAppPlaceDetails).mockClear().mockResolvedValue({ p1: { ...place, websiteUri: 'https://example.com/' } });
    await act(async () => void (await result.current.gen.mutateAsync(request)));
    await waitFor(() => expect(result.current.plan.data).toEqual({ ...plan, savedAt: expect.any(String) }));
    await waitFor(() => expect(result.current.details.data).toEqual({ p1: { ...place, websiteUri: 'https://example.com/' } }));
    expect(fetchAppPlaceDetails).toHaveBeenCalledTimes(1);
  });

  describe('after a generation timeout', () => {
    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-11-14T10:00:00Z'));
    });

    afterEach(() => jest.useRealTimers());

    it.each([false, true])('loads a newer saved plan and its details without regenerating (already cached: %s)', async (alreadyCached) => {
      const saved = { ...plan, createdAt: '2026-11-14T10:02:01Z' };
      const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
      client.setQueryData(tripPlanKey(TRIP_ID), plan);
      jest.mocked(generateAppTripPlan).mockRejectedValue(new TripPlanTimeoutError('timed out'));
      jest.mocked(fetchAppTripPlan).mockResolvedValueOnce(plan).mockResolvedValue(saved);
      jest.mocked(fetchAppPlaceDetails).mockResolvedValue({ p1: place });
      const { result, rerender } = await renderHook(({ showDetails }: { showDetails: boolean }) => ({
        gen: useGenerateTripPlan(TRIP_ID),
        details: usePlaceDetails(showDetails ? ['p1'] : [], 'pl'),
      }), { wrapper: setup(client), initialProps: { showDetails: false } });

      await act(async () => {
        result.current.gen.mutate(request);
        await jest.advanceTimersByTimeAsync(1);
      });
      expect(result.current.gen.isPending).toBe(true);
      expect(client.getQueryData(tripPlanKey(TRIP_ID))).toEqual(plan);

      if (alreadyCached) client.setQueryData(tripPlanKey(TRIP_ID), saved);
      await act(async () => jest.advanceTimersByTimeAsync(3_001));
      expect(result.current.gen.isSuccess).toBe(true);
      expect(client.getQueryData(tripPlanKey(TRIP_ID))).toEqual({ ...saved, savedAt: expect.any(String) });
      expect(generateAppTripPlan).toHaveBeenCalledTimes(1);
      expect(generateAppTripPlan).toHaveBeenCalledWith(request);

      await rerender({ showDetails: true });
      await waitFor(() => expect(result.current.details.data).toEqual({ p1: place }));
      expect(fetchAppPlaceDetails).toHaveBeenCalledWith(['p1'], 'pl');
    });

    it('ignores a previously saved plan and preserves the original error if recovery times out', async () => {
      const timeout = new TripPlanTimeoutError('timed out');
      jest.mocked(generateAppTripPlan).mockRejectedValue(timeout);
      jest.mocked(fetchAppTripPlan)
        .mockRejectedValueOnce(new Error('read failed'))
        .mockResolvedValueOnce({ ...plan, createdAt: '2026-11-14T09:59:00Z' })
        .mockReturnValue(new Promise(() => {}));
      const client = new QueryClient({ defaultOptions: { mutations: { retry: 2, retryDelay: 0, gcTime: Infinity } } });
      const { result } = await renderHook(() => useGenerateTripPlan(TRIP_ID), { wrapper: setup(client) });

      await act(async () => result.current.mutate(request));
      await act(async () => jest.advanceTimersByTimeAsync(30_001));

      expect(result.current.error).toBe(timeout);
      expect(fetchAppTripPlan).toHaveBeenCalledTimes(3);
      expect(fetchAppTripPlan).toHaveBeenLastCalledWith(TRIP_ID, expect.objectContaining({ aborted: true }));
      expect(generateAppTripPlan).toHaveBeenCalledTimes(1);
      expect(client.getQueryData(tripPlanKey(TRIP_ID))).toBeUndefined();
    });

    it('does not try to recover a non-timeout failure', async () => {
      const failure = new TripPlanCallError('failed', 'invalid response');
      jest.mocked(generateAppTripPlan).mockRejectedValue(failure);
      const { result } = await renderHook(() => useGenerateTripPlan(TRIP_ID), { wrapper: setup() });
      await act(async () => result.current.mutate(request));
      await waitFor(() => expect(result.current.error).toBe(failure));
      expect(fetchAppTripPlan).not.toHaveBeenCalled();
    });
  });

  it('a plan read that started before the generation cannot overwrite the generated plan', async () => {
    let resolveRead: (v: null) => void = () => {};
    jest.mocked(fetchAppTripPlan).mockReturnValue(new Promise((r) => (resolveRead = r)));
    jest.mocked(generateAppTripPlan).mockResolvedValue(response);
    const { result } = await renderHook(() => ({ gen: useGenerateTripPlan(TRIP_ID), plan: useTripPlan(TRIP_ID) }), { wrapper: setup() });
    await act(async () => void (await result.current.gen.mutateAsync(request)));
    await act(async () => resolveRead(null));
    // Observers are notified on a macrotask; let it flush before asserting the plan was not replaced.
    await act(async () => void (await new Promise((r) => setTimeout(r, 10))));
    expect(result.current.plan.data).toEqual({ ...plan, savedAt: expect.any(String) });
  });
});
