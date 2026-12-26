import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { fetchAppPlanChangeRequests } from '@/data/app-plan-adjust';
import { useRefetchOnReconnect } from '@/hooks/useRefetchOnReconnect';
import { tripPlanKey } from '@/hooks/useTripPlan';
import type { PlanChangeRequest } from '@/schemas';

export const planChangeRequestsKey = (tripId: string) => ['plan-change-requests', tripId] as const;

/**
 * The plan proposals of a trip (never stored on the phone: proposals need the internet). A request that became accepted since
 * the last read means the plan changed, so it is read again. A friend only ever gets their own requests (RLS).
 */
export function usePlanChangeRequests(tripId: string) {
  const queryClient = useQueryClient();
  const queryKey = planChangeRequestsKey(tripId);
  useRefetchOnReconnect(queryKey);
  // Another phone may have decided or proposed meanwhile. No polling; a read already running is reused.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void queryClient.refetchQueries({ queryKey: planChangeRequestsKey(tripId), exact: true }, { cancelRefetch: false });
    });
    return () => subscription.remove();
  }, [queryClient, tripId]);
  return useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const previous = queryClient.getQueryData<PlanChangeRequest[]>(queryKey);
      const requests = await fetchAppPlanChangeRequests(tripId, signal);
      const known = new Set(previous?.filter((r) => r.status === 'accepted').map((r) => r.id));
      if (previous && requests.some((r) => r.status === 'accepted' && !known.has(r.id))) {
        void queryClient.invalidateQueries({ queryKey: tripPlanKey(tripId) });
      }
      return requests;
    },
    networkMode: 'always',
    refetchOnMount: 'always',
    retry: false,
  });
}
