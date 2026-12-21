import { QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { createInMemoryTripRepository, type TripRepository } from '@/data/trip-repository';
import { useAddFlights } from '@/hooks/useAddFlights';
import { useCurrentTrip } from '@/hooks/useTrips';
import { AppProviders } from '@/providers/AppProviders';
import type { AddFlightsInput } from '@/schemas';
import { createTripInputFixture } from '@/test/fixtures';

const NOW = new Date('2026-10-04T12:00:00Z');
let n = 0;
const newId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

function setup(repository: TripRepository) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: 3 } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <AppProviders queryClient={queryClient} tripRepository={repository}>
      {children}
    </AppProviders>
  );
  return { wrapper, queryClient };
}

const extra = (tripId: string): AddFlightsInput => ({
  tripId,
  segments: [
    {
      direction: 'return',
      fromIata: 'BKK',
      departTz: 'Asia/Bangkok',
      toIata: 'WAW',
      arriveTz: 'Europe/Warsaw',
      departAt: '2026-12-01T09:00',
      arriveAt: '2026-12-01T17:00',
      flightNumber: 'LO80',
    },
  ],
});

beforeEach(() => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
});
afterEach(() => {
  jest.useRealTimers();
});

describe('useAddFlights', () => {
  it('calls addSegments and the current trip then shows the new legs', async () => {
    const repository = createInMemoryTripRepository({ now: () => NOW, newId });
    const trip = await repository.create(createTripInputFixture());
    const addSegments = jest.fn(repository.addSegments);
    const { wrapper } = setup({ ...repository, addSegments });
    const { result } = await renderHook(() => ({ current: useCurrentTrip(), add: useAddFlights() }), { wrapper });
    await waitFor(() => expect(result.current.current.data?.overview.segments).toHaveLength(3));

    await act(async () => {
      await result.current.add.mutateAsync(extra(trip.id));
    });

    expect(addSegments).toHaveBeenCalledWith(extra(trip.id));
    await waitFor(() => expect(result.current.current.data?.overview.segments).toHaveLength(4));
  });

  it('invalidates the trips queries', async () => {
    const repository = createInMemoryTripRepository({ now: () => NOW, newId });
    const trip = await repository.create(createTripInputFixture());
    const { wrapper, queryClient } = setup(repository);
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
    const { result } = await renderHook(() => useAddFlights(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync(extra(trip.id));
    });

    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['trips'] });
  });

  it('surfaces the error, tries once, and refreshes the trips queries', async () => {
    const repository = createInMemoryTripRepository({ now: () => NOW, newId });
    const trip = await repository.create(createTripInputFixture());
    const addSegments = jest.fn(() => Promise.reject(new Error('down')));
    const { wrapper, queryClient } = setup({ ...repository, addSegments });
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
    const { result } = await renderHook(() => useAddFlights(), { wrapper });
    invalidate.mockClear(); // the providers invalidate some queries on mount

    await act(async () => {
      await result.current.mutateAsync(extra(trip.id)).catch(() => {});
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(addSegments).toHaveBeenCalledTimes(1);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['trips'] });
  });

  it('has refetched the current trip from the server before the error shows (the insert may have committed)', async () => {
    const repository = createInMemoryTripRepository({ now: () => NOW, newId });
    const trip = await repository.create(createTripInputFixture());
    // The server stores the legs, then the response is lost.
    const addSegments = jest.fn(async (input: AddFlightsInput) => {
      await repository.addSegments(input);
      throw new Error('response lost');
    });
    const { wrapper } = setup({ ...repository, addSegments });
    const seenAtError: number[] = [];
    const { result } = await renderHook(
      () => {
        const current = useCurrentTrip();
        const add = useAddFlights();
        if (add.isError) seenAtError.push(current.data?.overview.segments.length ?? -1);
        return { current, add };
      },
      { wrapper },
    );
    await waitFor(() => expect(result.current.current.data?.overview.segments).toHaveLength(3));

    await act(async () => {
      await result.current.add.mutateAsync(extra(trip.id)).catch(() => {});
    });

    await waitFor(() => expect(result.current.add.isError).toBe(true));
    expect(seenAtError.length).toBeGreaterThan(0);
    expect(seenAtError.every((count) => count === 4)).toBe(true);
  });
});
