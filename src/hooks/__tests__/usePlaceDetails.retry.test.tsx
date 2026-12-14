import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { fetchAppPlaceDetails } from '@/data/app-trip-plan';
import { TripPlanCallError } from '@/data/trip-plan';
import { usePlaceDetails } from '@/hooks/usePlaceDetails';

jest.mock('@/data/app-trip-plan', () => ({ fetchAppPlaceDetails: jest.fn() }));

// Default QueryClient (retry 3): the hook must set its own no-retry policy.
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;

it('limit_reached is not retried and the typed error is exposed', async () => {
  jest.mocked(fetchAppPlaceDetails).mockRejectedValue(new TripPlanCallError('limit_reached', 'x'));
  const { result } = await renderHook(() => usePlaceDetails(['a'], 'en'), { wrapper });
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current.error).toBeInstanceOf(TripPlanCallError);
  expect((result.current.error as TripPlanCallError).kind).toBe('limit_reached');
  expect(fetchAppPlaceDetails).toHaveBeenCalledTimes(1);
});
