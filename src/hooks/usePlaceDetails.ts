import { useQuery, useQueryClient } from '@tanstack/react-query';

import { appLocalStore } from '@/data/app-local-store';
import { fetchAppPlaceDetails } from '@/data/app-trip-plan';
import { currentUserEpoch } from '@/data/local-store';
import { keepPlaceLocations } from '@/data/trip-plan-offline';
import { PLACE_LOCATIONS_KEY } from '@/hooks/usePlaceLocations';
import { useRefetchOnReconnect } from '@/hooks/useRefetchOnReconnect';
import type { PlaceDetails, PlaceDetailsRequest, TripPlan } from '@/schemas';

export const placeDetailsKey = (placeIds: string[], locale: PlaceDetailsRequest['locale']) => ['place-details', locale, [...placeIds].sort()] as const;

export const planPlaceIds = (plan: TripPlan) => [
  ...new Set(
    plan.days.flatMap((day) => [
      ...(day.cityPlaceId ? [day.cityPlaceId] : []),
      ...day.items.map((item) => item.placeId),
      ...(day.layovers ?? []).flatMap((layover) => layover.items.map((item) => item.placeId)),
    ]),
  ),
];

/**
 * Names and Maps links of stored place ids. Names and links stay in memory only (Google ToS allows storing just the placeId): staleTime/gcTime Infinity,
 * and the app persists no query cache.
 */
export function usePlaceDetails(placeIds: string[], locale: PlaceDetailsRequest['locale']) {
  const queryClient = useQueryClient();
  const queryKey = placeDetailsKey(placeIds, locale);
  useRefetchOnReconnect(queryKey, true);
  return useQuery<Record<string, PlaceDetails>>({
    queryKey,
    // Google may skip ids: merge over the previous (seeded) data so omitted places keep their names.
    queryFn: async () => {
      const epoch = currentUserEpoch();
      const previous = queryClient.getQueryData<Record<string, PlaceDetails>>(queryKey);
      const fetched = await fetchAppPlaceDetails(placeIds, locale);
      // Only what just arrived: writing the merged older places would restart their 30 days.
      await keepPlaceLocations(appLocalStore, Object.values(fetched), epoch);
      void queryClient.invalidateQueries({ queryKey: PLACE_LOCATIONS_KEY });
      return { ...previous, ...fetched };
    },
    networkMode: 'always',
    enabled: placeIds.length > 0,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
  });
}
