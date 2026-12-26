import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import type { z } from 'zod';

import type { TripRepository } from '@/data/trip-repository';
import { TRIPS_KEY } from '@/hooks/useTrips';
import { useTripRepository } from '@/providers/AppProviders';
import type { AddTripMemberInputSchema, RemoveTripMemberInputSchema, UpdateTripMemberInputSchema } from '@/schemas';

/**
 * One change to the people of a trip (friends-edit), like useAddFlights: never retried, and the trips are re-read on
 * success and on error (awaited), because a lost answer may have been saved.
 */
function useMemberMutation<Input>(run: (repository: TripRepository, input: Input) => Promise<void>, extraKeys: QueryKey[] = []) {
  const repository = useTripRepository();
  const queryClient = useQueryClient();
  const refresh = () => Promise.all([TRIPS_KEY, ...extraKeys].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  return useMutation({ retry: false, mutationFn: (input: Input) => run(repository, input), onSuccess: refresh, onError: refresh });
}

export const useAddTripMember = () =>
  useMemberMutation((repository, input: z.input<typeof AddTripMemberInputSchema>) => repository.addMember(input));

export const useUpdateTripMember = () =>
  useMemberMutation((repository, input: z.input<typeof UpdateTripMemberInputSchema>) => repository.updateMember(input));

/** Also re-reads the expenses: the removed member's synced rows changed with the send before the removal. */
export const useRemoveTripMember = () =>
  useMemberMutation((repository, input: z.input<typeof RemoveTripMemberInputSchema>) => repository.removeMember(input), [['expenses']]);
