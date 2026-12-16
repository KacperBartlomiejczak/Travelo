import { useMutation } from '@tanstack/react-query';

import { extractAppTicket } from '@/data/app-ticket-import';
import type { ExtractTicketRequest } from '@/schemas';

/** Reads one ticket through the Edge Function. Not cached and never retried: a call waits up to 45 s and spends a daily quota. */
export function useExtractTicket() {
  return useMutation({
    retry: false,
    mutationFn: (request: ExtractTicketRequest) => extractAppTicket(request),
  });
}
