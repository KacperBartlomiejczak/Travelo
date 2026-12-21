import { useQuery } from '@tanstack/react-query';

import { appLocalStore } from '@/data/app-local-store';
import { storedPlaceLocations } from '@/data/trip-plan-offline';

export const PLACE_LOCATIONS_KEY = ['place-locations'] as const;

/** Coordinates kept on the phone (at most 30 days), by placeId; works offline and after a restart. */
export function usePlaceLocations(placeIds: string[]) {
  return useQuery({
    queryKey: [...PLACE_LOCATIONS_KEY, [...placeIds].sort()],
    queryFn: () => storedPlaceLocations(appLocalStore, placeIds),
    networkMode: 'always',
    // Never served from memory on a new screen: they may have expired meanwhile.
    gcTime: 0,
  });
}
