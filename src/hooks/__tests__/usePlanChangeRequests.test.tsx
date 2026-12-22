import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { fetchAppPlanChangeRequests } from '@/data/app-plan-adjust';
import { PlanAdjustCallError } from '@/data/plan-adjust';
import { planChangeRequestsKey, usePlanChangeRequests } from '@/hooks/usePlanChangeRequests';
import { tripPlanKey } from '@/hooks/useTripPlan';
import type { PlanChangeRequest } from '@/schemas';
import { resetNetwork, setNetwork } from '@/test/mock-network';

jest.mock('@/data/app-plan-adjust', () => ({ fetchAppPlanChangeRequests: jest.fn() }));
jest.mock('@/data/app-trip-plan', () => ({}));

const TRIP_ID = '00000000-0000-4000-8000-0000000000a1';
// Partial on purpose: the hook under test reads only these fields.
const request = (status: PlanChangeRequest['status']) => ({ id: 'r1', tripId: TRIP_ID, status }) as PlanChangeRequest;

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
const fetchList = jest.mocked(fetchAppPlanChangeRequests);
const planInvalidated = () => client.getQueryState(tripPlanKey(TRIP_ID))?.isInvalidated;
const render = async () => (await renderHook(() => usePlanChangeRequests(TRIP_ID), { wrapper })).result;

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  client.setQueryData(tripPlanKey(TRIP_ID), null);
  fetchList.mockReset();
});

afterEach(async () => {
  await act(async () => resetNetwork());
  client.clear();
});

it('reads the requests of the trip', async () => {
  fetchList.mockResolvedValue([request('pending')]);
  const result = await render();
  await waitFor(() => expect(result.current.data).toEqual([request('pending')]));
  expect(fetchList).toHaveBeenCalledWith(TRIP_ID, expect.any(AbortSignal));
});

it('reads again on mount, even with a list in the cache', async () => {
  client.setQueryData(planChangeRequestsKey(TRIP_ID), []);
  fetchList.mockResolvedValue([request('pending')]);
  const result = await render();
  await waitFor(() => expect(result.current.data).toEqual([request('pending')]));
});

it('fails without retrying', async () => {
  fetchList.mockRejectedValue(new PlanAdjustCallError('failed', 'no table'));
  const result = await render();
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(fetchList).toHaveBeenCalledTimes(1);
  expect(planInvalidated()).toBe(false);
});

it('reads again when the connection comes back', async () => {
  await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
  fetchList.mockRejectedValueOnce(new PlanAdjustCallError('offline', 'x')).mockResolvedValue([]);
  const result = await render();
  await waitFor(() => expect(result.current.isError).toBe(true));
  await act(async () => setNetwork({ isConnected: true, isInternetReachable: true }));
  await waitFor(() => expect(result.current.data).toEqual([]));
});

it('the first read refetches no plan, even with an accepted request', async () => {
  fetchList.mockResolvedValue([request('accepted')]);
  const result = await render();
  await waitFor(() => expect(result.current.data).toBeDefined());
  expect(planInvalidated()).toBe(false);
});

it('a request that became accepted refetches the plan once', async () => {
  fetchList.mockResolvedValueOnce([request('pending')]).mockResolvedValue([request('accepted')]);
  const result = await render();
  await waitFor(() => expect(result.current.data).toBeDefined());
  const invalidate = jest.spyOn(client, 'invalidateQueries');
  await act(async () => void (await result.current.refetch()));
  await act(async () => void (await result.current.refetch()));
  expect(invalidate.mock.calls).toEqual([[{ queryKey: tripPlanKey(TRIP_ID) }]]);
});
