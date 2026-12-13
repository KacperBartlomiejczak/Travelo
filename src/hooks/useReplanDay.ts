import { useMutation, useQueryClient } from '@tanstack/react-query';

import { applyAppDayReplan, proposeAppDayReplan } from '@/data/app-trip-plan';
import type { TripPlanErrorKind } from '@/data/trip-plan';
import { placeDetailsKey } from '@/hooks/usePlaceDetails';
import { tripPlanKey } from '@/hooks/useTripPlan';
import type { PlaceDetails, ReplanDayApply, ReplanDayPropose } from '@/schemas';

/** Rest-of-day replan: propose returns a draft (trip plan untouched), apply swaps it in and caches the new plan. */
export function useReplanDay(tripId: string) {
  const queryClient = useQueryClient();
  const propose = useMutation({
    mutationFn: (input: ReplanDayPropose) => proposeAppDayReplan(input),
    onSuccess: ({ items, places }, input) => {
      queryClient.setQueryData<Record<string, PlaceDetails>>(
        placeDetailsKey([...new Set(items.map((item) => item.placeId))], input.locale),
        Object.fromEntries(places.map((place) => [place.placeId, place])),
      );
    },
  });
  const apply = useMutation({
    mutationFn: (input: ReplanDayApply) => applyAppDayReplan(input),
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
