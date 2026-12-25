import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { useIsOffline } from '@/providers/BudgetSync';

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
