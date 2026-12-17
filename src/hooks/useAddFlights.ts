import { useMutation, useQueryClient } from '@tanstack/react-query';

import type { AddFlightsInput } from '@/schemas';
import { TRIPS_KEY } from '@/hooks/useTrips';
import { useTripRepository } from '@/providers/AppProviders';

/**
 * Appends legs to an existing trip on the server (ticket-import-gaps #99); online only, the UI disables it offline.
 * Never retried by the mutation: a repeat after an unclear failure could add the same legs twice. After a failure the trips
 * are re-read from the server before the error shows: the insert may have committed with the response lost, and the caller's
 * duplicate check must see those legs, so its own retry does not add them again.
 */
export function useAddFlights() {
  const repository = useTripRepository();
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (input: AddFlightsInput) => repository.addSegments(input),
    // Awaited, so the caller that closes the sheet afterwards already sees the new legs.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: TRIPS_KEY }),
    // Awaited by TanStack before the error state is set, so the sheet never offers a retry on a stale snapshot.
    onError: () => queryClient.invalidateQueries({ queryKey: TRIPS_KEY }),
  });
}
