import { QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { createInMemoryTripRepository, type TripRepository } from '@/data/trip-repository';
import { useAddTripMember, useRemoveTripMember, useUpdateTripMember } from '@/hooks/useTripMembers';
import { TRIPS_KEY, useCurrentTrip } from '@/hooks/useTrips';
import { AppProviders } from '@/providers/AppProviders';
import type { CurrentTrip } from '@/schemas';
import { createTripInputFixture } from '@/test/fixtures';

const NOW = new Date('2026-10-04T12:00:00Z');
const NEW_ID = '7d3b2b8c-4e9f-4ca0-9d5e-3f4a5b6c7d8e';
let n = 0;
const newId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

async function setup(patch: (repository: TripRepository) => Partial<TripRepository> = () => ({})) {
  const base = createInMemoryTripRepository({ now: () => NOW, newId });
  const trip = await base.create(createTripInputFixture());
  const kasiaId = (await base.current())!.overview.members[0].id;
  const repository = { ...base, ...patch(base) };
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: 3 } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <AppProviders queryClient={queryClient} tripRepository={repository}>
      {children}
    </AppProviders>
  );
  return { wrapper, queryClient, tripId: trip.id, kasiaId };
}

beforeEach(() => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
});
afterEach(() => {
  jest.useRealTimers();
});

/** Each hook with its repository method and an input for the fixture trip. */
const HOOKS = [
  {
    name: 'useAddTripMember',
    method: 'addMember' as const,
    use: useAddTripMember,
    input: (tripId: string) => ({ id: NEW_ID, tripId, friend: { displayName: 'Ewa', interests: ['museums' as const], friendCode: null }, dailyBudgetMinor: 100000 }),
    extraKeys: [] as string[][],
  },
  {
    name: 'useUpdateTripMember',
    method: 'updateMember' as const,
    use: useUpdateTripMember,
    input: (tripId: string, kasiaId: string) => ({ id: kasiaId, tripId, displayName: 'Kasia B.' }),
    extraKeys: [] as string[][],
  },
  {
    name: 'useRemoveTripMember',
    method: 'removeMember' as const,
    use: useRemoveTripMember,
    input: (tripId: string, kasiaId: string) => ({ id: kasiaId, tripId }),
    extraKeys: [['expenses']],
  },
];

describe.each(HOOKS)('$name', ({ method, use, input, extraKeys }) => {
  it('calls the repository once and invalidates the trips (and what else it changes) on success', async () => {
    const calls: unknown[] = [];
    const { wrapper, queryClient, tripId, kasiaId } = await setup((base) => ({
      [method]: (arg: never) => {
        calls.push(arg);
        return (base[method] as (value: never) => Promise<void>)(arg);
      },
    }));
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
    const { result } = await renderHook(() => use(), { wrapper });
    invalidate.mockClear(); // the providers invalidate some queries on mount

    await act(async () => {
      await (result.current.mutateAsync as (value: unknown) => Promise<void>)(input(tripId, kasiaId));
    });

    expect(calls).toEqual([input(tripId, kasiaId)]);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['trips'] });
    extraKeys.forEach((queryKey) => expect(invalidate).toHaveBeenCalledWith({ queryKey }));
  });

  it('surfaces the error, tries once, and still invalidates (a lost answer may have been saved)', async () => {
    let attempts = 0;
    const { wrapper, queryClient, tripId, kasiaId } = await setup(() => ({
      [method]: () => {
        attempts++;
        return Promise.reject(new Error('down'));
      },
    }));
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
    const { result } = await renderHook(() => use(), { wrapper });
    invalidate.mockClear();

    await act(async () => {
      await (result.current.mutateAsync as (value: unknown) => Promise<void>)(input(tripId, kasiaId)).catch(() => {});
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(attempts).toBe(1);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['trips'] });
    extraKeys.forEach((queryKey) => expect(invalidate).toHaveBeenCalledWith({ queryKey }));
  });
});

describe('the current trip after a change', () => {
  it('has re-read the trip before the mutation resolves (the invalidation is awaited)', async () => {
    const { wrapper, queryClient, tripId, kasiaId } = await setup();
    const { result } = await renderHook(() => ({ current: useCurrentTrip(), update: useUpdateTripMember() }), { wrapper });
    await waitFor(() => expect(result.current.current.data?.overview.members[0].displayName).toBe('Kasia'));

    let cachedName: string | undefined;
    await act(async () => {
      await result.current.update.mutateAsync({ id: kasiaId, tripId, displayName: 'Kasia B.' });
      // Read right after the mutation resolves, before any re-render: only an awaited invalidation has refetched by now.
      cachedName = queryClient.getQueryData<CurrentTrip | null>([...TRIPS_KEY, 'current'])?.overview.members[0].displayName;
    });

    expect(cachedName).toBe('Kasia B.');
    await waitFor(() => expect(result.current.current.data?.overview.members[0].displayName).toBe('Kasia B.'));
  });

  it('shows the error only after the trip was re-read: a removal whose answer was lost is already visible', async () => {
    const { wrapper, tripId, kasiaId } = await setup((base) => ({
      removeMember: async (arg) => {
        await base.removeMember(arg);
        throw new Error('response lost');
      },
    }));
    const seenAtError: number[] = [];
    const { result } = await renderHook(
      () => {
        const current = useCurrentTrip();
        const remove = useRemoveTripMember();
        if (remove.isError) seenAtError.push(current.data?.overview.members.length ?? -1);
        return { current, remove };
      },
      { wrapper },
    );
    await waitFor(() => expect(result.current.current.data?.overview.members).toHaveLength(2));

    await act(async () => {
      await result.current.remove.mutateAsync({ id: kasiaId, tripId }).catch(() => {});
    });

    await waitFor(() => expect(result.current.remove.isError).toBe(true));
    expect(seenAtError.length).toBeGreaterThan(0);
    expect(seenAtError.every((count) => count === 1)).toBe(true);
  });
});
