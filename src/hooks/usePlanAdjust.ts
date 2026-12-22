import { useMutation, useQueryClient } from '@tanstack/react-query';

import { appLocalStore } from '@/data/app-local-store';
import { acceptAppPlanChange, proposeAppPlanChange, rejectAppPlanChange, sendAppPlanChange } from '@/data/app-plan-adjust';
import { currentUserEpoch } from '@/data/local-store';
import { PlanAdjustCallError } from '@/data/plan-adjust';
import { keepChangedTripPlan, keepPlaceLocations } from '@/data/trip-plan-offline';
import { placeDetailsKey } from '@/hooks/usePlaceDetails';
import { PLACE_LOCATIONS_KEY } from '@/hooks/usePlaceLocations';
import { planChangeRequestsKey } from '@/hooks/usePlanChangeRequests';
import { tripPlanKey } from '@/hooks/useTripPlan';
import type { AdjustPlanAccept, AdjustPlanPropose, AdjustPlanReject, AdjustPlanSend, PlaceDetails, PlanChangeRequest, TripPlan } from '@/schemas';

/** Plan proposals: propose makes a draft (a Discover place waits at once), a friend sends it, the organizer accepts or rejects it. */
export function usePlanAdjust(tripId: string) {
  const queryClient = useQueryClient();
  const listKey = planChangeRequestsKey(tripId);

  const updateList = async (request: PlanChangeRequest) => {
    await queryClient.cancelQueries({ queryKey: listKey });
    // A list that was never read stays unread: one request is not the whole list.
    queryClient.setQueryData<PlanChangeRequest[]>(listKey, (list) =>
      list && (list.some((r) => r.id === request.id) ? list.map((r) => (r.id === request.id ? request : r)) : [request, ...list]),
    );
    // Also restarts a read cancelled above; other requests may have expired on the server.
    void queryClient.invalidateQueries({ queryKey: listKey });
  };
  const onError = (error: Error) => {
    if (!(error instanceof PlanAdjustCallError)) return;
    // The server knows something this phone does not: read again what it is about.
    const stalePlan = error.kind === 'expired' || error.kind === 'not_found' || error.kind === 'already_in_plan';
    if (stalePlan || error.kind === 'already_pending') void queryClient.invalidateQueries({ queryKey: listKey });
    if (stalePlan) void queryClient.invalidateQueries({ queryKey: tripPlanKey(tripId) });
  };

  const propose = useMutation({
    mutationFn: async (input: AdjustPlanPropose) => {
      const epoch = currentUserEpoch();
      const proposal = await proposeAppPlanChange(input);
      await keepPlaceLocations(appLocalStore, proposal.places, epoch);
      void queryClient.invalidateQueries({ queryKey: PLACE_LOCATIONS_KEY });
      return proposal;
    },
    onError,
    onSuccess: async ({ request, places }, input) => {
      // A Discover place is no draft: it waits for the organizer already.
      if (request.target.kind === 'place') return updateList(request);
      // Removing and thinning bring no places: an empty entry must not replace cached details.
      if (places.length === 0) return;
      queryClient.setQueryData<Record<string, PlaceDetails>>(
        placeDetailsKey([...new Set(request.replacement.map((item) => item.placeId))], input.locale),
        Object.fromEntries(places.map((place) => [place.placeId, place])),
      );
    },
  });
  const send = useMutation({
    mutationFn: (input: AdjustPlanSend) => sendAppPlanChange(input),
    onSuccess: ({ request }) => updateList(request),
    onError,
  });
  const reject = useMutation({
    mutationFn: (input: AdjustPlanReject) => rejectAppPlanChange(input),
    onSuccess: ({ request }) => updateList(request),
    onError,
  });
  const accept = useMutation({
    mutationFn: async (input: AdjustPlanAccept) => {
      const epoch = currentUserEpoch();
      const { request, plan } = await acceptAppPlanChange(input);
      // A Discover place: the plan is recalculated later.
      if (!plan) return { request, plan };
      const previous = queryClient.getQueryData<TripPlan | null>(tripPlanKey(tripId));
      return { request, plan: await keepChangedTripPlan(appLocalStore, plan, epoch, previous) };
    },
    onSuccess: async ({ request, plan }) => {
      if (plan) {
        await queryClient.cancelQueries({ queryKey: tripPlanKey(tripId) });
        queryClient.setQueryData(tripPlanKey(tripId), plan);
      }
      await updateList(request);
    },
    onError,
  });
  return { propose, send, accept, reject };
}
