import { useMutation, useQueryClient } from '@tanstack/react-query';

import type { AddFlightsInput } from '@/schemas';
import { TRIPS_KEY } from '@/hooks/useTrips';
import { useTripRepository } from '@/providers/AppProviders';

/**
 * Appends legs to an existing trip on the server (ticket-import-gaps #99); online only, the UI disables it offline.
 * Never retried: a repeat after an unclear failure could add the same legs twice.
 */
export function useAddFlights() {
  const repository = useTripRepository();
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (input: AddFlightsInput) => repository.addSegments(input),
    // Awaited, so the caller that closes the sheet afterwards already sees the new legs.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: TRIPS_KEY }),
  });
}
