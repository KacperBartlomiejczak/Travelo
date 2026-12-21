import { useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { appLocalStore } from '@/data/app-local-store';
import { fetchAppTripPlan } from '@/data/app-trip-plan';
import { readTripPlan } from '@/data/trip-plan-offline';
import { useIsOffline } from '@/providers/BudgetSync';

export const tripPlanKey = (tripId: string) => ['trip-plan', tripId] as const;

/**
 * Reads a query again when the connection comes back (TanStack Query does not see the network in React Native).
 * Through the client, so the hook reads no result property and the caller's re-renders stay as they were.
 */
export function useRefetchOnReconnect(queryKey: QueryKey, onlyFailed = false) {
  const queryClient = useQueryClient();
  const offline = useIsOffline();
  const wasOffline = useRef(offline);
  useEffect(() => {
    if (wasOffline.current && !offline) {
      void queryClient.refetchQueries({ queryKey, exact: true, predicate: (query) => !onlyFailed || query.state.status === 'error' });
    }
    wasOffline.current = offline;
  });
}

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
