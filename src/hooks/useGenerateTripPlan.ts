import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';

import { appLocalStore } from '@/data/app-local-store';
import { fetchAppTripPlan, generateAppTripPlan } from '@/data/app-trip-plan';
import { currentUserEpoch } from '@/data/local-store';
import { TripPlanTimeoutError } from '@/data/trip-plan';
import { keepPlaceLocations, keepTripPlan } from '@/data/trip-plan-offline';
import { placeDetailsKey, planPlaceIds } from '@/hooks/usePlaceDetails';
import { PLACE_LOCATIONS_KEY } from '@/hooks/usePlaceLocations';
import { tripPlanKey } from '@/hooks/useTripPlan';
import type { GenerateTripPlanRequest, PlaceDetails, TripPlan } from '@/schemas';

const generateTripPlanKey = (tripId: string) => ['generate-trip-plan', tripId] as const;

const RECOVERY_WINDOW_MS = 30_000;
const RECOVERY_POLL_MS = 3_000;

async function recoverSavedPlan(tripId: string, isFresh: (plan: TripPlan) => boolean): Promise<TripPlan | null> {
  const controller = new AbortController();
  let deadline: ReturnType<typeof setTimeout> | undefined;
  let nextRead: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<null>((resolve) => {
    deadline = setTimeout(() => resolve(null), RECOVERY_WINDOW_MS);
  });
  const poll = async () => {
    while (!controller.signal.aborted) {
      const plan = await fetchAppTripPlan(tripId, controller.signal).catch(() => null);
      if (controller.signal.aborted) break;
      if (plan?.tripId === tripId && isFresh(plan)) return plan;
      await new Promise<void>((resolve) => { nextRead = setTimeout(resolve, RECOVERY_POLL_MS); });
    }
    return null;
  };
  try {
    return await Promise.race([expired, poll()]);
  } finally {
    clearTimeout(deadline);
    clearTimeout(nextRead);
    controller.abort();
  }
}

/** Generates a plan and caches its details, or recovers a late save and lets the usual details query load them. */
export function useGenerateTripPlan(tripId: string) {
  const queryClient = useQueryClient();
  const mutationKey = generateTripPlanKey(tripId);
  // Counts across observers, so a remounted screen still knows a generation for this trip is running.
  const inFlight = useIsMutating({ mutationKey }) > 0;
  const mutation = useMutation({
    mutationKey,
    retry: false,
    mutationFn: async (request: GenerateTripPlanRequest) => {
      const startedAt = Date.now();
      const queryKey = tripPlanKey(request.tripId);
      const cachedVersion = () => {
        const plan = queryClient.getQueryData<TripPlan | null>(queryKey);
        return plan ? Date.parse(plan.createdAt) : -Infinity;
      };
      const previousVersion = cachedVersion();
      const epoch = currentUserEpoch();
      try {
        const result = await generateAppTripPlan(request);
        const saved = await keepTripPlan(appLocalStore, result.plan, epoch);
        await keepPlaceLocations(appLocalStore, result.places, epoch);
        void queryClient.invalidateQueries({ queryKey: PLACE_LOCATIONS_KEY });
        return { ...result, plan: saved };
      } catch (error) {
        if (!(error instanceof TripPlanTimeoutError)) throw error;
        const plan = await recoverSavedPlan(request.tripId, (candidate) => {
          const version = Date.parse(candidate.createdAt);
          return version >= startedAt && version > previousVersion && version >= cachedVersion();
        });
        if (!plan) throw error;
        return { plan: await keepTripPlan(appLocalStore, plan, epoch) };
      }
    },
    onSuccess: async (result, request) => {
      const { plan } = result;
      // A read started before the generation must not land on top of the fresh plan.
      await queryClient.cancelQueries({ queryKey: tripPlanKey(plan.tripId) });
      queryClient.setQueryData(tripPlanKey(plan.tripId), plan);
      if (!('places' in result)) return;
      const detailsKey = placeDetailsKey(planPlaceIds(plan), request.locale);
      queryClient.setQueryData<Record<string, PlaceDetails>>(detailsKey, Object.fromEntries(result.places.map((place) => [place.placeId, place])));
      // The generator's places carry no website links (Pro-tier fields only): refresh them in the background, the plan stays on screen.
      void queryClient.invalidateQueries({ queryKey: detailsKey, exact: true });
    },
  });
  return { ...mutation, isPending: mutation.isPending || inFlight };
}
