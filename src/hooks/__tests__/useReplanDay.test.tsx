import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { applyAppDayReplan, proposeAppDayReplan } from '@/data/app-trip-plan';
import { placeDetailsKey } from '@/hooks/usePlaceDetails';
import { tripPlanKey } from '@/hooks/useTripPlan';
import type { ReplanDayApply, ReplanDayPropose, ReplanDayProposeResponse, TripPlan } from '@/schemas';

import { replanErrorCode, useReplanDay } from '../useReplanDay';

jest.mock('@/data/app-trip-plan', () => ({ proposeAppDayReplan: jest.fn(), applyAppDayReplan: jest.fn() }));

const TRIP_ID = '11111111-1111-4111-8111-111111111111';
const DRAFT_ID = '22222222-2222-4222-8222-222222222222';
const PROPOSE: ReplanDayPropose = { action: 'propose', tripId: TRIP_ID, date: '2026-12-10', fromSlot: 'afternoon', reasons: ['rain'], locale: 'en' } as ReplanDayPropose;
const APPLY: ReplanDayApply = { action: 'apply', tripId: TRIP_ID, draftId: DRAFT_ID };
const PLACE = { placeId: 'p1', name: 'Museum' } as ReplanDayProposeResponse['places'][number];
const PROPOSAL = { draftId: DRAFT_ID, items: [{ placeId: 'p1' }], places: [PLACE], remainingToday: 2 } as unknown as ReplanDayProposeResponse;
const OLD_PLAN = { tripId: TRIP_ID, days: [] } as unknown as TripPlan;
const NEW_PLAN = { tripId: TRIP_ID, days: [{ items: [] }] } as unknown as TripPlan;

let queryClient: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  queryClient.setQueryData(tripPlanKey(TRIP_ID), OLD_PLAN);
  jest.mocked(proposeAppDayReplan).mockResolvedValue(PROPOSAL);
  jest.mocked(applyAppDayReplan).mockResolvedValue(NEW_PLAN);
});

afterEach(() => queryClient.clear());

describe('useReplanDay', () => {
  it('propose calls the data fn with the input and leaves the trip-plan cache alone', async () => {
    const { result } = await renderHook(() => useReplanDay(TRIP_ID), { wrapper });
    await act(async () => {
      await expect(result.current.propose.mutateAsync(PROPOSE)).resolves.toEqual(PROPOSAL);
    });
    expect(proposeAppDayReplan).toHaveBeenCalledWith(PROPOSE);
    expect(queryClient.getQueryData(tripPlanKey(TRIP_ID))).toBe(OLD_PLAN);
  });

  it('propose writes the returned place details', async () => {
    const { result } = await renderHook(() => useReplanDay(TRIP_ID), { wrapper });
    await act(async () => {
      await result.current.propose.mutateAsync(PROPOSE);
    });
    expect(queryClient.getQueryData(placeDetailsKey(['p1'], 'en'))).toEqual({ p1: PLACE });
  });

  it('apply writes the returned plan into the trip-plan cache', async () => {
    const { result } = await renderHook(() => useReplanDay(TRIP_ID), { wrapper });
    await act(async () => {
      await result.current.apply.mutateAsync(APPLY);
    });
    expect(applyAppDayReplan).toHaveBeenCalledWith(APPLY);
    expect(queryClient.getQueryData(tripPlanKey(TRIP_ID))).toEqual({ ...NEW_PLAN, savedAt: expect.any(String) });
  });
});

it('apply keeps the settings of the plan it updates (the answer has none)', async () => {
  const settings = { scope: { kind: 'city_only' }, extraCities: [], preferences: [] };
  queryClient.setQueryData(tripPlanKey(TRIP_ID), { ...OLD_PLAN, settings });
  const { result } = await renderHook(() => useReplanDay(TRIP_ID), { wrapper });
  await act(async () => {
    await result.current.apply.mutateAsync(APPLY);
  });
  expect(queryClient.getQueryData(tripPlanKey(TRIP_ID))).toMatchObject({ ...NEW_PLAN, settings });
});

describe('replanErrorCode', () => {
  it.each([
    ['limit_reached', 'quota'],
    ['no_places', 'no_places'],
    ['pro_required', 'pro_required'],
    ['failed', 'generic'],
    ['not_found', 'generic'],
    ['forbidden', 'generic'],
  ] as const)('%s → %s', (kind, code) => {
    expect(replanErrorCode(kind)).toBe(code);
  });
});

it('a plan read that was running does not write over the replanned day', async () => {
  let answer!: (plan: TripPlan) => void;
  const reading = queryClient
    .fetchQuery({ queryKey: tripPlanKey(TRIP_ID), queryFn: () => new Promise<TripPlan>((resolve) => (answer = resolve)), staleTime: 0 })
    .catch(() => {});
  const { result } = await renderHook(() => useReplanDay(TRIP_ID), { wrapper });
  await act(async () => {
    await result.current.apply.mutateAsync(APPLY);
  });
  await act(async () => {
    answer(OLD_PLAN);
    await reading;
  });
  expect(queryClient.getQueryData(tripPlanKey(TRIP_ID))).toMatchObject(NEW_PLAN);
});
