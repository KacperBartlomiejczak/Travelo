import { useQuery, useQueryClient } from '@tanstack/react-query';

import { fetchAppPlaceDetails } from '@/data/app-trip-plan';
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
 * Names and Maps links of stored place ids. In memory only (Google ToS allows storing just the placeId): staleTime/gcTime Infinity,
 * and the app persists no query cache.
 */
export function usePlaceDetails(placeIds: string[], locale: PlaceDetailsRequest['locale']) {
  const queryClient = useQueryClient();
  const queryKey = placeDetailsKey(placeIds, locale);
  return useQuery<Record<string, PlaceDetails>>({
    queryKey,
    // Google may skip ids: merge over the previous (seeded) data so omitted places keep their names.
    queryFn: async () => ({ ...queryClient.getQueryData<Record<string, PlaceDetails>>(queryKey), ...(await fetchAppPlaceDetails(placeIds, locale)) }),
    enabled: placeIds.length > 0,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
  });
}
