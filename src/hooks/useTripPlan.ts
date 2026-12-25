import { useQuery } from '@tanstack/react-query';

import { appLocalStore } from '@/data/app-local-store';
import { fetchAppTripPlan } from '@/data/app-trip-plan';
import { readTripPlan } from '@/data/trip-plan-offline';
import { useRefetchOnReconnect } from '@/hooks/useRefetchOnReconnect';

export const tripPlanKey = (tripId: string) => ['trip-plan', tripId] as const;

/**
 * The saved plan of a trip (null = none yet); the phone's copy (`fromCopy`) when the server cannot be reached.
 * No automatic retries: the user retries.
 */
export function useTripPlan(tripId: string) {
  useRefetchOnReconnect(tripPlanKey(tripId));
  return useQuery({
    queryKey: tripPlanKey(tripId),
    queryFn: () => readTripPlan(() => fetchAppTripPlan(tripId), appLocalStore, tripId),
    networkMode: 'always',
    retry: false,
  });
}
