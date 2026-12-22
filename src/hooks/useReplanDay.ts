import { useMutation, useQueryClient } from '@tanstack/react-query';

import { appLocalStore } from '@/data/app-local-store';
import { applyAppDayReplan, proposeAppDayReplan } from '@/data/app-trip-plan';
import { currentUserEpoch } from '@/data/local-store';
import type { TripPlanErrorKind } from '@/data/trip-plan';
import { keepChangedTripPlan, keepPlaceLocations } from '@/data/trip-plan-offline';
import { placeDetailsKey } from '@/hooks/usePlaceDetails';
import { PLACE_LOCATIONS_KEY } from '@/hooks/usePlaceLocations';
import { tripPlanKey } from '@/hooks/useTripPlan';
import type { PlaceDetails, ReplanDayApply, ReplanDayPropose, TripPlan } from '@/schemas';

/** Rest-of-day replan: propose returns a draft (trip plan untouched), apply swaps it in and caches the new plan. */
export function useReplanDay(tripId: string) {
  const queryClient = useQueryClient();
  const propose = useMutation({
    mutationFn: async (input: ReplanDayPropose) => {
      const epoch = currentUserEpoch();
      const proposal = await proposeAppDayReplan(input);
      await keepPlaceLocations(appLocalStore, proposal.places, epoch);
      void queryClient.invalidateQueries({ queryKey: PLACE_LOCATIONS_KEY });
      return proposal;
    },
    onSuccess: ({ items, places }, input) => {
      queryClient.setQueryData<Record<string, PlaceDetails>>(
        placeDetailsKey([...new Set(items.map((item) => item.placeId))], input.locale),
        Object.fromEntries(places.map((place) => [place.placeId, place])),
      );
    },
  });
  const apply = useMutation({
    mutationFn: async (input: ReplanDayApply) => {
      const epoch = currentUserEpoch();
      const plan = await applyAppDayReplan(input);
      return keepChangedTripPlan(appLocalStore, plan, epoch, queryClient.getQueryData<TripPlan | null>(tripPlanKey(tripId)));
    },
    onSuccess: async (plan) => {
      await queryClient.cancelQueries({ queryKey: tripPlanKey(tripId) });
      queryClient.setQueryData(tripPlanKey(tripId), plan);
    },
  });
  return { propose, apply };
}

/** Sheet error code for a failed call; 'offline' is shown via the screen's offline flag, so it falls to 'generic' here. */
export function replanErrorCode(kind: TripPlanErrorKind): 'quota' | 'no_places' | 'pro_required' | 'generic' {
  if (kind === 'limit_reached') return 'quota';
  if (kind === 'no_places' || kind === 'pro_required') return kind;
  return 'generic';
}
