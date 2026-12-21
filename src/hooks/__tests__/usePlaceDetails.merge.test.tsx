import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { fetchAppPlaceDetails } from '@/data/app-trip-plan';
import { placeDetailsKey, usePlaceDetails } from '@/hooks/usePlaceDetails';
import type { PlaceDetails } from '@/schemas';

jest.mock('@/data/app-trip-plan', () => ({ fetchAppPlaceDetails: jest.fn() }));

const place = (placeId: string, name: string, websiteUri: string | null = null): PlaceDetails => ({
  placeId,
  name,
  address: null,
  googleMapsUri: `https://maps.google.com/?cid=${placeId}`,
  websiteUri,
  location: null,
});

it('a partial refresh keeps the seeded names of places the response omitted', async () => {
  const client = new QueryClient();
  client.setQueryData(placeDetailsKey(['a', 'b'], 'en'), { a: place('a', 'Seeded A'), b: place('b', 'Seeded B') });
  jest.mocked(fetchAppPlaceDetails).mockResolvedValue({ a: place('a', 'Fresh A', 'https://a.example') });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result } = await renderHook(() => usePlaceDetails(['a', 'b'], 'en'), { wrapper });
  await client.invalidateQueries({ queryKey: placeDetailsKey(['a', 'b'], 'en'), exact: true });
  await waitFor(() => expect(result.current.data?.a?.name).toBe('Fresh A'));
  expect(result.current.data?.b?.name).toBe('Seeded B');
});
